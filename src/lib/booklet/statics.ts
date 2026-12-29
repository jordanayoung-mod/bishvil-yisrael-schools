/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import sharp from "sharp";
import { ACCENTS, CHAPTERS, CLOSING_TITLES, coverTheme, OPENING_LINE, type BookletData } from "./content";
import { art, fontPath, logo, PPI, px, PX } from "./assets";

// Everything in the booklet that does not change between students (art, titles, plates, frames) is drawn
// into one fixed picture per page, so it cannot be moved or broken by accident. Only the student's own
// words, photos and name stay as live text.
export const C = { blue: "#17365D", red: "#BE3A2C", ochre: "#E8B34B", cream: "#FAF3E3", paper: "#FFF8EA", ink: "#1D2A3A", brown: "#6B5A3E", cream2: "#F7ECD2" };
export type Face = "secular" | "suez" | "heebo" | "frank";
const FAMILY: Record<Face, string> = { secular: "Secular One", suez: "Suez One", heebo: "Heebo Black", frank: "Frank Ruhl Libre Bold" };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type TextImage = { buf: Buffer; w: number; h: number };
export async function textImage(text: string, face: Face, sizePt: number, color: string, o: { widthMm?: number; dpi?: number; letter?: number; align?: "left" | "right" | "centre" } = {}): Promise<TextImage> {
  const markup = `<span foreground="${color}"${o.letter ? ` letter_spacing="${Math.round(o.letter * 1024)}"` : ""}>${esc(text)}</span>`;
  const dpi = o.dpi ?? PPI;
  const { data, info } = await sharp({ text: { text: markup, font: `${FAMILY[face]} ${sizePt}`, fontfile: fontPath(face), dpi, rgba: true, wrap: "word", align: o.align ?? "right", ...(o.widthMm ? { width: Math.round(o.widthMm * dpi / 25.4) } : {}) } }).png().toBuffer({ resolveWithObject: true });
  return { buf: data, w: info.width, h: info.height };
}

type Layer = { input: Buffer; left: number; top: number };
const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
const rect = (xMm: number, yMm: number, wMm: number, hMm: number, fill: string) => `<rect x="${px(xMm)}" y="${px(yMm)}" width="${px(wMm)}" height="${px(hMm)}" fill="${fill}"/>`;
const PAGE_W = px(210), PAGE_H = px(297);
async function finish(layers: Layer[]): Promise<Buffer> {
  return sharp({ create: { width: PAGE_W, height: PAGE_H, channels: 3, background: C.cream } }).composite(layers)
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}
const at = async (t: Promise<TextImage>, rightMm: number, topMm: number): Promise<{ layer: Layer; img: TextImage; bottomMm: number }> => {
  const img = await t; return { layer: { input: img.buf, left: px(rightMm) - img.w, top: px(topMm) }, img, bottomMm: topMm + img.h / PX };
};
const centred = (img: TextImage, xMm: number, yMm: number, wMm: number, hMm: number): Layer => ({ input: img.buf, left: px(xMm) + Math.round((px(wMm) - img.w) / 2), top: px(yMm) + Math.round((px(hMm) - img.h) / 2) });

export const PAGE = { x: 16, right: 187, w: 171, railX: 196 }; // chapter text column (mm)

/** Chapter page: banner, rail, number plate, accent line, "station n of total", title and concept. */
export async function chapterBackground(station: number, n: number, total: number): Promise<{ jpeg: Buffer; topMm: number }> {
  const accent = ACCENTS[station - 1], ch = CHAPTERS[station];
  const [banner, num, kicker, title, concept] = await Promise.all([
    art(`banner-${String(station).padStart(2, "0")}.jpg`, 210, 36),
    textImage(String(n).padStart(2, "0"), "secular", 34, C.cream),
    at(textImage(`תחנה ${n} מתוך ${total}`, "heebo", 9, accent, { letter: 1 }), PAGE.right, 49),
    textImage(ch.title, "secular", 24, C.blue, { widthMm: PAGE.w }),
    textImage(ch.concept, "suez", 12, C.brown, { widthMm: PAGE.w })
  ]);
  const titleTop = 55.5, conceptTop = titleTop + title.h / PX + 1.5;
  const layers: Layer[] = [
    { input: svg(PAGE_W, PAGE_H, rect(PAGE.railX, 36, 14, 261, C.blue) + rect(14, 22, 30, 15, C.blue) + rect(PAGE.x, 45.5, PAGE.w, 1.3, accent)), left: 0, top: 0 },
    { input: banner, left: 0, top: 0 },
    { input: svg(PAGE_W, PAGE_H, rect(14, 22, 30, 15, C.blue)), left: 0, top: 0 },
    centred(num, 14, 22, 30, 15), kicker.layer,
    { input: title.buf, left: px(PAGE.right) - title.w, top: px(titleTop) },
    { input: concept.buf, left: px(PAGE.right) - concept.w, top: px(conceptTop) }
  ];
  return { jpeg: await finish(layers), topMm: conceptTop + concept.h / PX + 6 };
}

export async function mapBackground(): Promise<{ jpeg: Buffer; rowsTop: number }> {
  const [bg, kicker, title, opening] = await Promise.all([
    art("map-path.jpg", 210, 58),
    at(textImage("הדרך", "heebo", 9, C.red, { letter: 1 }), PAGE.right, 62),
    at(textImage("מפת המסע", "secular", 38, C.blue), PAGE.right, 67),
    textImage(OPENING_LINE, "suez", 15, C.blue, { widthMm: PAGE.w - 6 })
  ]);
  const openTop = title.bottomMm + 3;
  const layers: Layer[] = [
    { input: svg(PAGE_W, PAGE_H, rect(PAGE.railX, 58, 14, 239, C.blue) + rect(PAGE.right - 1.4, openTop, 1.4, opening.h / PX, C.red)), left: 0, top: 0 },
    { input: bg, left: 0, top: 0 }, kicker.layer, title.layer,
    { input: opening.buf, left: px(PAGE.right - 5) - opening.w, top: px(openTop) }
  ];
  return { jpeg: await finish(layers), rowsTop: openTop + opening.h / PX + 6 };
}

export async function stationTitle(station: number, sizePt: number): Promise<TextImage> {
  return textImage(CHAPTERS[station].title, "secular", sizePt, C.blue, { widthMm: 150 });
}
/** A numbered square for the journey map. */
export async function mapChip(n: number, station: number, sizeMm: number): Promise<Buffer> {
  const num = await textImage(String(n), "secular", 15, C.cream);
  return sharp({ create: { width: px(sizeMm), height: px(sizeMm), channels: 3, background: ACCENTS[station - 1] } })
    .composite([{ input: num.buf, left: Math.round((px(sizeMm) - num.w) / 2), top: Math.round((px(sizeMm) - num.h) / 2) }]).png().toBuffer();
}

export async function coverBackground(d: Pick<BookletData, "dateLabel" | "kita">): Promise<Buffer> {
  const [bg, school, kicker, title, tag, date] = await Promise.all([
    art("cover-v1.jpg", 210, 297),
    logo("logo-amit.png", 30),
    at(textImage("אמי״ת מודיעין · שכבת י׳", "heebo", 10, "#C0392B", { letter: 1.5 }), 194, 14),
    at(textImage("בשביל ישראל", "secular", 54, C.blue), 194, 21),
    textImage("המסע שלי", "secular", 20, C.cream2),
    textImage(d.dateLabel, "heebo", 9.5, C.cream2, { letter: 1 })
  ]);
  const tagTop = title.bottomMm + 4;
  const layers: Layer[] = [
    { input: bg, left: 0, top: 0 }, { input: school, left: px(21), top: px(9) }, kicker.layer, title.layer,
    { input: svg(PAGE_W, PAGE_H, rect(194 - 46, tagTop, 46, 12, C.red) + rect(132, 249, 62, 30, coverTheme(d.kita).plate) + rect(16, 268, 36, 9, C.red) + rect(202, 0, 8, 297, coverTheme(d.kita).plate)), left: 0, top: 0 },
    centred(tag, 194 - 46, tagTop, 46, 12), centred(date, 16, 268, 36, 9)
  ];
  return finish(layers);
}

export type BoxKind = "short" | "norm" | "band" | "feature";
export const CLOSING_BOXES: { x: number; y: number; w: number; h: number; kind: BoxKind }[] = [
  { x: 108, y: 92, w: 86, h: 40, kind: "short" }, { x: 16, y: 92, w: 86, h: 40, kind: "norm" },
  { x: 108, y: 136, w: 86, h: 40, kind: "short" }, { x: 16, y: 136, w: 86, h: 40, kind: "norm" },
  { x: 16, y: 180, w: 178, h: 27, kind: "band" }, { x: 16, y: 211, w: 178, h: 52, kind: "feature" }
];
export async function closingBackground(closing: BookletData["closing"]): Promise<Buffer> {
  const [bg, kicker, title, sub] = await Promise.all([
    art("closing-olive.jpg", 210, 56),
    at(textImage("סיום", "heebo", 9, C.red, { letter: 1 }), 194, 60),
    at(textImage("מה החלק שלי?", "secular", 34, C.blue), 194, 65),
    textImage("חוזרים לתחנה 1: מי אני, עכשיו?", "suez", 12, C.brown)
  ]);
  const layers: Layer[] = [{ input: bg, left: 0, top: 0 }, kicker.layer, title.layer, { input: sub.buf, left: px(194) - sub.w, top: px(title.bottomMm + 1) }];
  for (let i = 0; i < CLOSING_BOXES.length; i++) {
    const b = CLOSING_BOXES[i], item = closing?.[i];
    if (!item) continue;
    const dark = b.kind === "band";
    const t = await textImage(CLOSING_TITLES[i] ?? item.title, "secular", 14.5, dark ? C.ochre : C.blue);
    layers.push({ input: svg(PAGE_W, PAGE_H, rect(b.x, b.y, b.w, b.h, dark ? C.blue : C.paper) + rect(b.x, b.y, b.w, 1.5, dark ? C.ochre : C.red)), left: 0, top: 0 },
      { input: t.buf, left: px(b.x + b.w - 5) - t.w, top: px(b.y + 5) });
  }
  return finish(layers);
}

export async function backBackground(): Promise<Buffer> {
  const [bg, kicker, title, line] = await Promise.all([
    art("back.jpg", 210, 297),
    at(textImage("אחרית דבר", "heebo", 9, C.ochre, { letter: 1 }), 194, 56),
    at(textImage("בשביל ישראל — המסע שלי", "secular", 30, C.cream), 194, 62),
    textImage("החוברת הזאת מספרת את סיפורו של מסע בשביל ישראל, במילים של התלמיד עצמו.", "frank", 12, "#E9EEF5", { widthMm: 178 })
  ]);
  return finish([{ input: bg, left: 0, top: 0 }, kicker.layer, title.layer, { input: line.buf, left: px(194) - line.w, top: px(93) }]);
}
export const PPI_USED = PPI;
