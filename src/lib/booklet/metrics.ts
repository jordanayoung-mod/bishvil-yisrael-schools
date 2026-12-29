/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { textImage, type Face } from "./statics";

// Word widths measured once with the real fonts, so a slide's text can be fitted before it is placed.
const widths = new Map<string, number>();
async function wordWidth(face: Face, word: string): Promise<number> {
  const key = `${face}|${word}`;
  const hit = widths.get(key);
  if (hit !== undefined) return hit;
  const img = await textImage(word, face, 100, "#000000", { dpi: 72 }); // 100 pt at 72 dpi: 1 px = 1 pt
  widths.set(key, img.w); return img.w;
}
export async function measureWords(face: Face, words: string[]): Promise<void> {
  await Promise.all([...new Set(words)].map(w => wordWidth(face, w)));
}
/** Number of lines `text` takes in a box `widthMm` wide at `sizePt`, with a small safety margin. */
export async function countLines(face: Face, text: string, sizePt: number, widthMm: number): Promise<number> {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const [space, a, b] = await Promise.all([wordWidth(face, "א א"), wordWidth(face, "א"), 0]);
  const gap = Math.max(0, space - 2 * a + b) * sizePt / 100;
  const room = widthMm * 72 / 25.4 * 0.965;
  let lines = 1, used = 0;
  for (const w of words) {
    const ww = (await wordWidth(face, w)) * sizePt / 100;
    if (used && used + gap + ww > room) { lines++; used = ww; } else used += (used ? gap : 0) + ww;
  }
  return lines;
}
