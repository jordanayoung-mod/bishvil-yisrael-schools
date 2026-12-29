/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readMedia } from "../storage-server";
import type { Visual } from "./content";

export type PhotoInput = { station: number; url: string | null; caption: string };
export type PhotoDecision = { station: number; tier: 1 | 2 | 3 | 4 | 5; source: string; score: number | null; note: string; credit?: string };

const BOOK = path.join(process.cwd(), "src", "booklet");
// Stock library for place-based chapters: src/booklet/stock/manifest.json = { "8": [{ "file": "x.jpg", "caption": "...", "credit": "Name (licence)" }] }.
async function stockFor(station: number): Promise<{ file: string; caption: string; credit: string } | null> {
  try {
    const manifest = JSON.parse(await readFile(path.join(BOOK, "stock", "manifest.json"), "utf8")) as Record<string, { file: string; caption: string; credit: string }[]>;
    return manifest[String(station)]?.[0] ?? null;
  } catch { return null; }
}

// Scores the five tests from the photo rubric as far as software can judge them (0-2 each, 10 in all). Meaning and
// specificity come from the student's own caption; resolution, focus and exposure come from the pixels.
export async function scorePhoto(buf: Uint8Array, caption: string) {
  const img = sharp(buf, { failOn: "none" }).rotate();
  const meta = await img.metadata();
  const w = meta.width ?? 0, h = meta.height ?? 0;
  const small = await img.clone().resize(256, 256, { fit: "inside" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { data, info } = small;
  // Focus: variance of a Laplacian over the downsized frame.
  let sum = 0, sumSq = 0, n = 0, lum = 0;
  for (let y = 1; y < info.height - 1; y++) for (let x = 1; x < info.width - 1; x++) {
    const i = y * info.width + x;
    const lap = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - info.width] - data[i + info.width];
    sum += lap; sumSq += lap * lap; n++; lum += data[i];
  }
  const variance = n ? sumSq / n - (sum / n) ** 2 : 0, mean = n ? lum / n : 0;
  const words = caption.trim().split(/\s+/).filter(Boolean).length;
  const quality = Math.min(w, h) >= 1000 || w >= 1500 ? 2 : w >= 800 ? 1 : 0;
  const focus = variance >= 60 ? 2 : variance >= 20 ? 1 : 0;
  const exposure = mean >= 45 && mean <= 215 ? 2 : mean >= 25 && mean <= 235 ? 1 : 0;
  const meaning = words >= 8 ? 2 : words >= 4 ? 1 : 0;
  const specificity = words >= 12 ? 2 : words >= 6 ? 1 : 0;
  const score = quality + focus + exposure + meaning + specificity;
  return { score, w, h, focus, variance, mean, blurredBeyondUse: focus === 0 && variance < 8 };
}

// Warm grade toward the booklet palette, mild sharpening, sRGB. The photo is never cropped: the panel takes the photo's own
// shape (within a sensible range for its layout) and, if the photo is more extreme than that, the rest is filled with the panel blue.
const ASPECT = { wide: [0.3, 0.55], mid: [0.5, 0.85], portrait: [1.1, 1.5], small: [1.1, 1.5], strip: [0.2, 0.5] } as const;
async function optimize(buf: Uint8Array, kind: keyof typeof ASPECT, width: number): Promise<{ src: string; aspect: number }> {
  const oriented = await sharp(buf, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
  const [lo, hi] = ASPECT[kind];
  const aspect = Math.min(hi, Math.max(lo, oriented.info.height / oriented.info.width));
  const height = Math.round(width * aspect);
  const out = await sharp(oriented.data)
    .resize(width, height, { fit: "contain", background: "#17365d" })
    .linear([1.04, 1.0, 0.94], [2, 0, -2]).modulate({ saturation: 1.05 }).sharpen({ sigma: 0.7 })
    .toColourspace("srgb").jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return { src: `data:image/jpeg;base64,${out.toString("base64")}`, aspect: height / width };
}
export const SIZE = { wide: [1380, 470], mid: [680, 420], portrait: [420, 540], small: [310, 450], strip: [1380, 280] } as const;

// Decision ladder: student photo (symbolic, then usable) -> real stock photo -> no panel. No empty placeholder ever prints.
export async function choosePhoto(input: PhotoInput, used: Set<string>, stockUsed: { n: number }): Promise<{ visual: Visual | null; decision: PhotoDecision }> {
  const { station, caption } = input;
  if (input.url) {
    const media = await readMedia(input.url);
    if (media) {
      try {
        const buf = media.bytes;
        const hash = (await sharp(buf, { failOn: "none" }).rotate().resize(8, 8, { fit: "fill" }).greyscale().raw().toBuffer()).toString("hex");
        const s = await scorePhoto(buf, caption);
        const portrait = s.h > s.w * 1.1;
        if (used.has(hash)) throw new Error("duplicate");
        if (!s.blurredBeyondUse && s.score >= 5) {
          used.add(hash);
          const tier = s.score >= 7 ? 1 : 2;
          const kind = tier === 1 ? (portrait ? "portrait" : "wide") : (portrait ? "small" : "mid");
          const img = await optimize(buf, kind, SIZE[kind][0]);
          return {
            visual: { src: img.src, aspect: img.aspect, caption: caption.trim(), kind, tier, source: "student" },
            decision: { station, tier, source: "student", score: s.score, note: `${s.w}x${s.h}, focus ${s.focus}` }
          };
        }
      } catch { /* falls through to stock */ }
    }
  }
  const stock = stockUsed.n < 4 ? await stockFor(station) : null;
  if (stock) {
    stockUsed.n++;
    const buf = await readFile(path.join(BOOK, "stock", stock.file));
    const img = await optimize(buf, "strip", SIZE.strip[0]);
    return {
      visual: { src: img.src, aspect: img.aspect, caption: stock.caption, kind: "strip", tier: 3, source: "stock", credit: stock.credit },
      decision: { station, tier: 3, source: "stock", score: null, note: stock.file, credit: stock.credit }
    };
  }
  return { visual: null, decision: { station, tier: 5, source: "none", score: null, note: "no usable student photo, no stock photo available" } };
}
