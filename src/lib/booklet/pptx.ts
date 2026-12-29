/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import PptxGenJS from "pptxgenjs";
import { ACCENTS, coverTheme, type BookletData, type BookletSection } from "./content";
import { SIZE } from "./photos";
import { countLines, measureWords } from "./metrics";
import { backBackground, C, chapterBackground, CLOSING_BOXES, closingBackground, coverBackground, mapBackground, mapChip, PAGE, stationTitle } from "./statics";
import { PX } from "./assets";

// The booklet as a PowerPoint file: one fixed A4 slide per page. The art and titles are fixed pictures behind
// the text; the student's own words, photos and name are live and editable.
const hex = (c: string) => c.replace("#", "");
const IN = (mm: number) => mm / 25.4;
const FONT = { secular: "Secular One", suez: "Suez One", heebo: "Heebo", frank: "Frank Ruhl Libre" } as const;
const b64 = (buf: Buffer, mime = "image/jpeg") => `${mime};base64,${buf.toString("base64")}`;
const stripData = (src: string) => src.replace(/^data:/, "");
const ptMm = (pt: number) => pt * 25.4 / 72;
const BODY_MAX = 13, BODY_COMFY = 11, BODY_MIN = 9.5, BODY_FLOOR = 8, LH = 1.5, GAP = 2.6;

type Slide = ReturnType<PptxGenJS["addSlide"]>;
function text(s: Slide, t: string | PptxGenJS.TextProps[], o: { x: number; y: number; w: number; h: number; face: keyof typeof FONT; size: number; color: string; bold?: boolean; align?: "left" | "right" | "center" | "justify"; line?: number; spacing?: number; valign?: "top" | "middle" }) {
  s.addText(t as never, {
    x: IN(o.x), y: IN(o.y), w: IN(o.w), h: IN(o.h), fontFace: FONT[o.face], fontSize: o.size, color: hex(o.color), bold: o.bold ?? o.face === "frank",
    align: o.align ?? "right", valign: o.valign ?? "top", margin: 0, rtlMode: true, lang: "he-IL", wrap: true, fit: "none",
    ...(o.line ? { lineSpacing: o.line } : {}), ...(o.spacing ? { charSpacing: o.spacing } : {}), paraSpaceAfter: 0, paraSpaceBefore: 0
  });
}
const rect = (s: Slide, p: PptxGenJS, x: number, y: number, w: number, h: number, fill: string) =>
  s.addShape(p.ShapeType.rect, { x: IN(x), y: IN(y), w: IN(w), h: IN(h), fill: { color: hex(fill) }, line: { color: hex(fill), width: 0 } });

async function paragraphsHeight(paras: string[], size: number, widthMm: number): Promise<number> {
  let h = 0;
  for (const p of paras) h += (await countLines("frank", p, size, widthMm)) * ptMm(size * LH) + GAP;
  return h - (paras.length ? GAP : 0);
}
function bodyRuns(paras: string[], size: number): PptxGenJS.TextProps[] {
  return paras.map((p, i) => ({ text: p, options: { breakLine: i < paras.length - 1, paraSpaceAfter: GAP * 72 / 25.4 } }));
}

type Block = { photoW: number; photoH: number; capH: number; capSize: number };
async function photoBlock(v: NonNullable<BookletSection["visual"]>, widthMm: number): Promise<Block & { h: number; imgH: number }> {
  const [pw, ph] = SIZE[v.kind];
  const imgW = widthMm - 5, imgH = imgW * (v.aspect ?? ph / pw), capSize = 9.5;
  const capH = (await countLines("heebo", v.caption, capSize, imgW)) * ptMm(capSize * 1.4);
  return { photoW: widthMm, photoH: 2.5 + imgH + 1.5 + capH + 2.5, capH, capSize, h: 2.5 + imgH + 1.5 + capH + 2.5, imgH };
}
function drawPhoto(s: Slide, p: PptxGenJS, v: NonNullable<BookletSection["visual"]>, x: number, y: number, w: number, b: Awaited<ReturnType<typeof photoBlock>>) {
  rect(s, p, x, y, w, b.h, C.blue);
  s.addImage({ data: stripData(v.src), x: IN(x + 2.5), y: IN(y + 2.5), w: IN(w - 5), h: IN(b.imgH), altText: v.caption });
  text(s, v.caption, { x: x + 2.5, y: y + 2.5 + b.imgH + 1.5, w: w - 5, h: b.capH + 1, face: "heebo", size: b.capSize, color: C.cream, bold: true, line: b.capSize * 1.4 });
}

export type PptxResult = { pptx: Buffer; fit: { chapter: number; size: number; overflowMm: number }[] };

export async function buildPptx(d: BookletData): Promise<PptxResult> {
  const p = new PptxGenJS();
  p.defineLayout({ name: "A4", width: IN(210), height: IN(297) });
  p.layout = "A4"; p.rtlMode = true;
  p.title = `${d.name} · בשביל ישראל`; p.author = "בשביל ישראל"; p.company = "אמי״ת מודיעין";
  const total = d.sections.length, fits: PptxResult["fit"] = [];

  // Warm the width cache for every word used on a slide.
  const words = (t: string) => t.split(/\s+/).filter(Boolean);
  await Promise.all([
    measureWords("frank", [...d.sections.flatMap(s => s.body.flatMap(words)), ...d.sections.flatMap(s => words(s.takeaway)), ...d.sections.flatMap(s => words(s.thread)), ...(d.closing ?? []).flatMap(c => (c ? words(c.text) : [])), ...d.sections.flatMap(s => words(s.takeaway)), "א", "א א"]),
    measureWords("suez", [...d.sections.flatMap(s => words(s.takeaway)), ...d.sections.flatMap(s => words(s.thread)), ...(d.closing ?? []).flatMap(c => (c ? words(c.text) : [])), "א", "א א"]),
    measureWords("heebo", [...d.sections.flatMap(s => (s.visual ? words(s.visual.caption) : [])), "א", "א א"])
  ]);

  const footer = (s: Slide, pageNo: number) => {
    text(s, `${d.name} · ${d.kita}`, { x: PAGE.x, y: 285, w: 120, h: 5, face: "heebo", size: 9.5, color: C.blue, bold: true, align: "right" });
    text(s, String(pageNo), { x: PAGE.x, y: 284, w: 20, h: 6, face: "secular", size: 14, color: C.red, align: "left" });
  };

  // 1. Cover
  {
    const s = p.addSlide(); s.background = { data: b64(await coverBackground(d)) };
    text(s, d.name, { x: 136, y: 252, w: 54, h: 10, face: "secular", size: 21, color: coverTheme(d.kita).name, align: "right" });
    text(s, `כיתה ${d.kita}`, { x: 136, y: 264, w: 54, h: 8, face: "heebo", size: 11, color: coverTheme(d.kita).kita, bold: true, align: "right", spacing: 1 });
  }

  // 2. Journey map
  {
    const s = p.addSlide(); const { jpeg, rowsTop } = await mapBackground(); s.background = { data: b64(jpeg) };
    const rowH = Math.min(20, (277 - rowsTop) / total);
    for (let i = 0; i < total; i++) {
      const sec = d.sections[i], y = rowsTop + i * rowH;
      s.addImage({ data: b64(await mapChip(i + 1, sec.station, 22), "image/png"), x: IN(PAGE.right - 11), y: IN(y), w: IN(11), h: IN(11) });
      const t = await stationTitle(sec.station, 13.5);
      s.addImage({ data: b64(t.buf, "image/png"), x: IN(PAGE.right - 14 - t.w / PX), y: IN(y), w: IN(t.w / PX), h: IN(t.h / PX) });
      let size = 10.5; while (size > 9 && (await countLines("frank", sec.takeaway, size, 157)) > 2) size -= 0.5;
      text(s, sec.takeaway, { x: PAGE.x, y: y + t.h / PX + 1, w: 157, h: ptMm(size * 1.4) * 2 + 1, face: "frank", size, color: "#4A4234", line: size * 1.4 });
    }
    footer(s, 2);
  }

  // 3.. Chapters
  for (let i = 0; i < total; i++) {
    const sec = d.sections[i], n = i + 1, accent = ACCENTS[sec.station - 1], v = sec.visual;
    const s = p.addSlide(); const { jpeg, topMm } = await chapterBackground(sec.station, n, total); s.background = { data: b64(jpeg) };
    const W = PAGE.w, bottom = 279, avail = bottom - topMm;
    const [first, ...rest] = sec.body;
    const side = !!v && (v.kind === "portrait" || v.kind === "small" || v.kind === "mid");
    const photoW = !v ? 0 : side ? (v.kind === "portrait" ? 54 : v.kind === "small" ? 42 : 86) : W;
    let scale = 1, size = BODY_MAX, chosen: null | { total: number; gap: number } = null;
    const layoutFor = async (sz: number, sc: number) => {
      const blk = v ? await photoBlock(v, photoW * sc) : null;
      const textW = side ? W - photoW * sc - 6 : W;
      const leadH = await paragraphsHeight([first], sz, W);
      const restH = rest.length ? await paragraphsHeight(rest, sz, textW) : 0;
      const tkLines = await countLines("suez", sec.takeaway, 15, W - 10), tkH = 4 + 4.5 + tkLines * ptMm(15 * 1.35) + 4;
      const thLines = await countLines("suez", sec.thread, 12, W - 20), thH = 3 + thLines * ptMm(12 * 1.4) + 1;
      const mid = side ? Math.max(restH, blk?.h ?? 0) : (blk ? blk.h : 0) + (rest.length ? GAP + restH : 0);
      const parts = [leadH, mid, tkH, thH].filter(x => x > 0);
      return { blk, textW, leadH, restH, tkH, thH, mid, sum: parts.reduce((a, b) => a + b, 0), gaps: parts.length - 1 };
    };
    let L = await layoutFor(size, scale);
    const GMIN = 3;
    // A page must never spill: shrink the text first, then the wide photo, and only as a last resort go below the normal minimum size.
    while (L.sum + L.gaps * GMIN > avail && size > BODY_COMFY) { size -= 0.5; L = await layoutFor(size, scale); }
    while (L.sum + L.gaps * GMIN > avail && scale > 0.6 && v) { scale -= 0.1; L = await layoutFor(size, scale); }
    while (L.sum + L.gaps * GMIN > avail && size > BODY_MIN) { size -= 0.5; L = await layoutFor(size, scale); }
    while (L.sum + L.gaps * GMIN > avail && size > BODY_FLOOR) { size -= 0.5; L = await layoutFor(size, scale); }
    const gap = Math.min(7, Math.max(GMIN, (avail - L.sum) / Math.max(1, L.gaps)));
    chosen = { total: L.sum + L.gaps * gap, gap };
    fits.push({ chapter: n, size, overflowMm: Math.max(0, +(chosen.total - avail).toFixed(1)) });

    let y = topMm;
    text(s, [{ text: first, options: {} }], { x: PAGE.x, y, w: W, h: L.leadH + 1, face: "frank", size, color: C.ink, align: "justify", line: size * LH });
    y += L.leadH + gap;
    if (v && L.blk && !side) {
      const pw = photoW * scale; drawPhoto(s, p, v, PAGE.x + (W - pw) / 2, y, pw, L.blk); // centred in the text column when the frame is narrower than it
      y += L.blk.h + (rest.length ? GAP + gap * 0.4 : 0);
      if (rest.length) { s.addText(bodyRuns(rest, size) as never, { x: IN(PAGE.x), y: IN(y), w: IN(W), h: IN(L.restH + 1), fontFace: FONT.frank, fontSize: size, color: hex(C.ink), bold: true, align: "justify", valign: "top", margin: 0, rtlMode: true, lang: "he-IL", lineSpacing: size * LH, fit: "none" }); y += L.restH + gap; }
      else y += gap * 0.6;
    } else if (v && L.blk && side) {
      drawPhoto(s, p, v, PAGE.x, y, photoW * scale, L.blk);
      if (rest.length) s.addText(bodyRuns(rest, size) as never, { x: IN(PAGE.x + photoW * scale + 6), y: IN(y), w: IN(L.textW), h: IN(L.restH + 1), fontFace: FONT.frank, fontSize: size, color: hex(C.ink), bold: true, align: "justify", valign: "top", margin: 0, rtlMode: true, lang: "he-IL", lineSpacing: size * LH, fit: "none" });
      y += L.mid + gap;
    } else if (rest.length) {
      s.addText(bodyRuns(rest, size) as never, { x: IN(PAGE.x), y: IN(y), w: IN(W), h: IN(L.restH + 1), fontFace: FONT.frank, fontSize: size, color: hex(C.ink), bold: true, align: "justify", valign: "top", margin: 0, rtlMode: true, lang: "he-IL", lineSpacing: size * LH, fit: "none" });
      y += L.restH + gap;
    }
    // Takeaway
    rect(s, p, PAGE.x, y, W, L.tkH, accent);
    text(s, "המשפט שנשאר איתי", { x: PAGE.x + 5, y: y + 4, w: W - 10, h: 4, face: "heebo", size: 8, color: C.ochre, bold: true, spacing: 1 });
    text(s, sec.takeaway, { x: PAGE.x + 5, y: y + 8.5, w: W - 10, h: L.tkH - 9, face: "suez", size: 15, color: C.cream, line: 15 * 1.35 });
    y += L.tkH + gap;
    // Thread
    rect(s, p, PAGE.x, y, W, 0.4, C.ochre);
    rect(s, p, PAGE.right - 13, y + 2.5, 13, 5, C.red);
    text(s, "הלאה", { x: PAGE.right - 13, y: y + 2.5, w: 13, h: 5, face: "heebo", size: 8, color: C.cream, bold: true, align: "center", valign: "middle", spacing: 1 });
    text(s, sec.thread, { x: PAGE.x, y: y + 3, w: W - 18, h: L.thH, face: "suez", size: 12, color: C.blue, line: 12 * 1.4 });
    footer(s, i + 3);
  }

  // Closing
  if (d.closing) {
    const s = p.addSlide(); s.background = { data: b64(await closingBackground(d.closing)) };
    for (let i = 0; i < CLOSING_BOXES.length; i++) {
      const b = CLOSING_BOXES[i], item = d.closing[i]; if (!item) continue;
      const face = b.kind === "short" || b.kind === "band" ? "suez" : "frank";
      let size = b.kind === "band" ? 16 : b.kind === "short" ? 15 : 12;
      const room = b.h - 15, wMm = b.w - 10;
      while (size > 9 && (await countLines(face, item.text, size, wMm)) * ptMm(size * 1.4) > room) size -= 0.5;
      text(s, item.text, { x: b.x + 5, y: b.y + 13, w: wMm, h: room, face, size, color: b.kind === "band" ? C.cream : face === "suez" ? C.blue : C.ink, align: b.kind === "feature" ? "justify" : "right", line: size * 1.4 });
    }
    footer(s, total + 3);
  }

  // Back page
  {
    const s = p.addSlide(); s.background = { data: b64(await backBackground()) };
    text(s, `${d.name} · כיתה ${d.kita} · אמי״ת מודיעין, שכבת י׳ · ${d.dateLabel}.`, { x: 16, y: 80, w: 178, h: 9, face: "frank", size: 12, color: "#E9EEF5" });
    if (d.credits.length) text(s, `צילומים: ${d.credits.join(" · ")}`, { x: 16, y: 106, w: 178, h: 9, face: "heebo", size: 8, color: "#C9D3E0", bold: true });
    if (d.lastLine) {
      rect(s, p, 192.5, 122, 1.5, 34, C.red);
      text(s, d.lastLine, { x: 16, y: 122, w: 172, h: 34, face: "suez", size: 21, color: C.ochre, line: 21 * 1.45 });
    }
  }
  const out = await p.write({ outputType: "nodebuffer" });
  return { pptx: Buffer.from(out as ArrayBuffer), fit: fits };
}
