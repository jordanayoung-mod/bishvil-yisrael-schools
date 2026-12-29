/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { openDB } from "idb";
import { request, type AppState } from "./client";
import { checkReadiness, shabbatActive } from "./rules";
import { PRACTICE_STATION, STATIONS } from "./stations";
import type { Draft, Submission } from "./types";
type Store = "drafts" | "cache";
type LocalDb = {
  put(store: Store, value: unknown, key: string): Promise<unknown>;
  get(store: Store, key: string): Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  getAllKeys(store: Store): Promise<string[]>;
};
// Some phones (in-app browsers, Lockdown Mode, private tabs) have no IndexedDB at all. The app then keeps drafts in memory
// for the open session instead of failing, so the student can still write and submit.
const memoryStores: Record<Store, Map<string, unknown>> = { drafts: new Map(), cache: new Map() };
const memoryDb: LocalDb = {
  async put(store, value, key) { memoryStores[store].set(key, value); return key; },
  async get(store, key) { return memoryStores[store].get(key); },
  async getAllKeys(store) { return [...memoryStores[store].keys()]; }
};
// Some phones accept the database but then refuse to store a photo or recording ("Failed to write blobs", "Error preparing
// Blob/File data"). A failed write must never stop a student from submitting, so the draft is kept in memory instead, and a
// copy without the media is saved to the phone so the written answers survive a reload.
const withoutMedia = (value: unknown): unknown => {
  if (!value || typeof value !== "object") return value;
  const { photo, side_media, extra_media, ...rest } = value as Record<string, unknown>; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest;
};
export function resilient(real: LocalDb, memory: Record<Store, Map<string, unknown>> = memoryStores): LocalDb {
  return {
    async put(store, value, key) {
      try {
        const result = await real.put(store, value, key);
        memory[store].delete(key);
        return result;
      } catch (error) {
        console.error("Saving on the phone failed, keeping it in memory", error);
        memory[store].set(key, value);
        try { await real.put(store, withoutMedia(value), key); } catch { /* memory copy is enough */ }
        return key;
      }
    },
    async get(store, key) {
      if (memory[store].has(key)) return memory[store].get(key);
      try { return await real.get(store, key); } catch { return undefined; }
    },
    async getAllKeys(store) {
      let keys: string[] = [];
      try { keys = await real.getAllKeys(store); } catch { /* ignore */ }
      return [...new Set([...keys, ...memory[store].keys()])];
    }
  };
}
let opened: Promise<LocalDb> | null = null;
const database = (): Promise<LocalDb> => {
  if (opened) return opened;
  opened = (async (): Promise<LocalDb> => {
    try {
      if (typeof indexedDB === "undefined") return memoryDb;
      return resilient(await openDB("bishvil-yisrael-v1", 1, {
        upgrade(db) {
          db.createObjectStore("drafts");
          db.createObjectStore("cache");
        }
      }) as unknown as LocalDb);
    } catch (error) {
      console.error("IndexedDB unavailable, keeping drafts in memory", error);
      return memoryDb;
    }
  })();
  return opened;
};
const draftKey = (user: string, station: number) => `${user}:${station}`;
export async function saveDraft(user: string, draft: Draft) {
  const db = await database();
  await db.put("drafts", draft, draftKey(user, draft.station_number));
}
export async function loadDraft(user: string, station: number): Promise<Draft | undefined> {
  return (await database()).get("drafts", draftKey(user, station));
}
export async function cacheState(user: string, state: AppState) { await (await database()).put("cache", state, user); }
export async function cachedState(user: string): Promise<AppState | undefined> { return (await database()).get("cache", user); }
export async function saveLocal<T>(key: string, value: T) { await (await database()).put("cache", value, key); }
export async function getLocal<T>(key: string): Promise<T | undefined> { return (await database()).get("cache", key); }

async function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("לא ניתן להמיר את התמונה.")), type, quality
  ));
}
type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };
// Safari rejects some createImageBitmap uses, so fall back to decoding through an <img>.
async function decodeImage(file: Blob): Promise<Decoded> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("empty image");
      return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("לא הצלחנו לקרוא את התמונה. נסה לצלם שוב או לבחור תמונה אחרת.");
    }
  }
}
export async function photoVersions(file: Blob): Promise<{ web: Blob; print: Blob }> {
  const decoded = await decodeImage(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("הדפדפן לא תומך בעיבוד תמונות.");
    let print: Blob;
    if (file.type === "image/jpeg") print = file; // original JPEG bytes are kept untouched for print
    else {
      canvas.width = decoded.width; canvas.height = decoded.height;
      context.drawImage(decoded.source, 0, 0);
      print = await encode(canvas, "image/jpeg", 0.97);
    }
    let scale = Math.min(1, 1800 / Math.max(decoded.width, decoded.height));
    let quality = 0.88;
    let type = "image/webp";
    for (let attempt = 0; attempt < 18; attempt++) {
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
      let web = await encode(canvas, type, quality);
      // Safari cannot encode WebP from a canvas and silently returns PNG: use a JPEG preview instead.
      if (type === "image/webp" && web.type !== "image/webp") { type = "image/jpeg"; web = await encode(canvas, type, quality); }
      if (web.size <= 400 * 1024) return { web, print };
      if (quality > 0.5) quality -= 0.1;
      else scale *= 0.75;
    }
    throw new Error("לא ניתן לכווץ את התמונה לגודל הנדרש.");
  } finally { decoded.close(); }
}
const previewKind = (web: Blob, base: "web" | "side-photo") => web.type === "image/jpeg" ? `${base}-jpeg` : base;
async function upload(user: string, station: number, kind: string, blob: Blob): Promise<string> {
  if (!user || blob.size > 25 * 1024 * 1024) throw new Error("הקובץ גדול מדי. המגבלה היא 25 מגה־בייט.");
  const result = await request<{ uploadUrl: string; publicUrl: string; contentType: string }>("/api/upload-url", { station_number: station, kind });
  const response = await fetch(result.uploadUrl, { method: "PUT", headers: { "Content-Type": result.contentType }, body: blob });
  if (!response.ok) throw new Error("העלאת התמונה נכשלה. הקובץ נשמר בנייד; נסה שוב.");
  return result.publicUrl;
}
const active = new Map<string, Promise<Submission>>();
export function submitDraft(user: string, draft: Draft): Promise<Submission> {
  const key = draftKey(user, draft.station_number);
  const existing = active.get(key);
  if (existing) return existing;
  const operation = syncDraft(user, draft).finally(() => active.delete(key));
  active.set(key, operation);
  return operation;
}
async function syncDraft(user: string, draft: Draft): Promise<Submission> {
  if (shabbatActive()) throw new Error("שבת שלום. חוזרים במוצאי שבת.");
  const station = draft.station_number === 0 ? PRACTICE_STATION : STATIONS[draft.station_number - 1];
  if (checkReadiness(draft, station).length) throw new Error("יש להשלים את השדות המסומנים לפני ההגשה.");
  let photo_web_url = draft.photo_web_url, photo_print_url = draft.photo_print_url;
  if (draft.photo && (!photo_web_url || !photo_print_url)) {
    const versions = await photoVersions(draft.photo);
    [photo_web_url, photo_print_url] = await Promise.all([
      upload(user, draft.station_number, previewKind(versions.web, "web"), versions.web), upload(user, draft.station_number, "print", versions.print)
    ]);
  }
  const side_media_urls: string[] = [];
  if (draft.side_quest_completed && draft.side_media) {
    for (const media of draft.side_media) {
      if (station.side_quest?.media === "audio") {
        const format = media.type.split(";")[0];
        if (!["audio/webm", "audio/mp4", "audio/ogg"].includes(format)) throw new Error("פורמט ההקלטה אינו נתמך.");
        const kind = format === "audio/mp4" ? "side-audio-mp4" : format === "audio/ogg" ? "side-audio-ogg" : "side-audio";
        side_media_urls.push(await upload(user, draft.station_number, kind, media));
      } else {
        const preview = (await photoVersions(media)).web;
        side_media_urls.push(await upload(user, draft.station_number, previewKind(preview, "side-photo"), preview));
      }
    }
  }
  // Optional extra photos: only the slots the student filled are uploaded. The explanations are renumbered to match,
  // so explanation k always belongs to the k-th uploaded photo, and empty explanations are not sent.
  const extra_media_urls: string[] = [];
  const answers: Record<string, string> = {};
  for (const [key, value] of Object.entries(draft.answers)) if (!key.startsWith("extra_note_") && value.trim()) answers[key] = value;
  for (let i = 0; i < (station.extra_photos_he?.length ?? 0); i++) {
    const media = draft.extra_media?.[i];
    if (!media) continue;
    const note = draft.answers[`extra_note_${i}`]?.trim();
    if (!note) throw new Error("חסר הסבר לאחת התמונות הנוספות.");
    answers[`extra_note_${extra_media_urls.length}`] = note;
    const preview = (await photoVersions(media)).web;
    extra_media_urls.push(await upload(user, draft.station_number, previewKind(preview, "side-photo"), preview));
  }
  // The practice station has no source or takeaway boxes; the server still expects them to be non-empty.
  const filler = (value: string) => draft.station_number === 0 ? value.trim() || "-" : value;
  const result = await request<{ submission: Submission }>("/api/mission-check", {
    station_number: draft.station_number, source_citation_text: station.no_source ? "-" : filler(draft.source_citation_text),
    source_own_words_text: station.no_source ? "-" : filler(draft.source_own_words_text), answers,
    takeaway_text: filler(draft.takeaway_text), photo_caption: filler(draft.photo_caption),
    photo_web_url, photo_print_url, side_quest_completed: draft.side_quest_completed, side_media_urls,
    extra_media_urls
  });
  // An older network result must never overwrite edits made while it was in flight.
  const current = await loadDraft(user, draft.station_number);
  if (current?.revision === draft.revision) {
    await saveDraft(user, { ...current, photo_web_url, photo_print_url, queued: false });
  }
  return result.submission;
}
export async function queuedDrafts(user: string): Promise<Draft[]> {
  const db = await database();
  const keys = await db.getAllKeys("drafts");
  const drafts: Draft[] = [];
  for (const key of keys) {
    if (String(key).startsWith(`${user}:`)) {
      const draft: Draft = await db.get("drafts", key);
      if (draft.queued) drafts.push(draft);
    }
  }
  return drafts;
}
