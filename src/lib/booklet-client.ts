/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { ZipWriter } from "./zip";

const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export type BookletPerson = { id: string; full_name: string; kita: string };
const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim();
export const bookletFile = (p: BookletPerson) => `bishvil-yisrael-${safe(p.full_name)}-${safe(p.kita)}.pptx`;

export async function fetchBooklet(studentId: string, regenerate = false): Promise<{ file: Uint8Array; cached: boolean }> {
  const res = await fetch("/api/teacher/booklet", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({ studentId, regenerate })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null) as { error?: string } | null;
    throw new Error(err?.error ?? "הפקת החוברת לא הושלמה. נסה שוב.");
  }
  return { file: new Uint8Array(await res.arrayBuffer()), cached: res.headers.get("X-Booklet-Cached") === "1" };
}
export function saveBlob(bytes: Uint8Array[] | Uint8Array, name: string, type: string) {
  const blob = new Blob(Array.isArray(bytes) ? bytes as BlobPart[] : [bytes as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// "Save as" window: Chrome and Edge on a computer let the teacher pick the folder and file name. The window has to open
// straight from the click (before the booklet is built), so it is asked first and the file is written when it is ready.
// Safari and Firefox have no such window, so they fall back to a normal download.
type PickerOptions = { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] };
type FileHandle = { createWritable(): Promise<{ write(data: BlobPart): Promise<void>; close(): Promise<void> }> };
export type Saver = { viaPicker: boolean; save(parts: Uint8Array[] | Uint8Array): Promise<void> };
/** Returns null when the teacher closes the window without choosing. */
export async function askWhereToSave(name: string, type: string, extension: string): Promise<Saver | null> {
  const picker = (window as unknown as { showSaveFilePicker?: (o: PickerOptions) => Promise<FileHandle> }).showSaveFilePicker;
  if (typeof picker !== "function") return { viaPicker: false, save: async parts => saveBlob(parts, name, type) };
  try {
    const handle = await picker.call(window, { suggestedName: name, types: [{ description: extension === ".zip" ? "ZIP" : "PowerPoint", accept: { [type]: [extension] } }] });
    return { viaPicker: true, save: async parts => {
      const w = await handle.createWritable();
      for (const part of Array.isArray(parts) ? parts : [parts]) await w.write(part as BlobPart);
      await w.close();
    } };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    return { viaPicker: false, save: async parts => saveBlob(parts, name, type) }; // the window could not open: download normally
  }
}
/** Builds one booklet and hands it back. Nothing is saved until the teacher presses the download button, which calls save():
 *  Chrome and Edge then open a "Save as" window, other browsers do a normal download. save() returns false when the window was closed. */
export type BuiltFile = { save: () => Promise<boolean> };
export async function buildOne(p: BookletPerson, regenerate = false): Promise<BuiltFile> {
  const { file } = await fetchBooklet(p.id, regenerate);
  return { save: async () => { const saver = await askWhereToSave(bookletFile(p), PPTX, ".pptx"); if (!saver) return false; await saver.save(file); return true; } };
}
// A whole class: one request per student (so a slow or failed student never stops the rest), then a single ZIP that is saved on the download button.
export async function buildClass(people: BookletPerson[], kita: string, onProgress: (done: number, total: number, name: string) => void): Promise<{ made: number; failed: { name: string; reason: string }[]; save?: () => Promise<boolean> }> {
  const zip = new ZipWriter(), parts: Uint8Array[] = [], failed: { name: string; reason: string }[] = [];
  let made = 0;
  for (let i = 0; i < people.length; i++) {
    onProgress(i, people.length, people[i].full_name);
    try { const { file } = await fetchBooklet(people[i].id); parts.push(zip.add(bookletFile(people[i]), file)); made++; }
    catch (e) { failed.push({ name: people[i].full_name, reason: e instanceof Error ? e.message : "שגיאה" }); }
  }
  onProgress(people.length, people.length, "");
  if (!made) return { made, failed };
  parts.push(zip.finish());
  return { made, failed, save: async () => { const saver = await askWhereToSave(`bishvil-yisrael-booklets-${safe(kita)}.zip`, "application/zip", ".zip"); if (!saver) return false; await saver.save(parts); return true; } };
}
