/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const BOOK = path.join(process.cwd(), "src", "booklet");
export const FONT_FILES = { secular: "secular-one.ttf", suez: "suez-one.ttf", heebo: "heebo.ttf", frank: "frank-ruhl.ttf" } as const;
export const fontPath = (f: keyof typeof FONT_FILES) => path.join(BOOK, "fonts", FONT_FILES[f]);
export const PPI = 150; // the fixed page pictures are drawn at 150 ppi: sharp on screen and in print, a few hundred KB each
export const PX = PPI / 25.4;
export const px = (mm: number) => Math.round(mm * PX);

const cache = new Map<string, Buffer>();
/** Artwork cropped to the exact area it fills on an A4 page. */
export async function art(file: string, widthMm: number, heightMm: number): Promise<Buffer> {
  const key = `${file}:${widthMm}x${heightMm}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = await sharp(await readFile(path.join(BOOK, "assets", file)))
    .resize(px(widthMm), px(heightMm), { fit: "cover", position: sharp.strategy.attention }).toBuffer();
  cache.set(key, out); return out;
}
/** A logo with a transparent background, scaled to the given height. */
export async function logo(file: string, heightMm: number): Promise<Buffer> {
  return sharp(await readFile(path.join(BOOK, "assets", file))).resize({ height: px(heightMm) }).png().toBuffer();
}
export async function fontFiles(): Promise<{ name: string; data: Buffer }[]> {
  return Promise.all((Object.keys(FONT_FILES) as (keyof typeof FONT_FILES)[]).map(async k => ({ name: FONT_FILES[k], data: await readFile(fontPath(k)) })));
}
