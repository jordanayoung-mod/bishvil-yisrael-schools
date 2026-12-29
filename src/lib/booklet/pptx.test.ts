import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
vi.mock("server-only", () => ({}));
import { CHAPTERS, OPENING_LINE } from "./content";
import { buildPptx } from "./pptx";
import { SIZE } from "./photos";
import sharp from "sharp";

const WORDS = "אני חושב שזה חשוב מאוד לזכור מה ראיתי ושמעתי בדרך ולהבין מה זה אומר עבורי ועבור האנשים שפגשתי".split(" ");
const para = (n: number, seed = 0) => Array.from({ length: n }, (_, i) => WORDS[(i * 7 + seed) % WORDS.length]).join(" ") + ".";
const photo = async (kind: keyof typeof SIZE) => ({ src: `data:image/jpeg;base64,${(await sharp({ create: { width: SIZE[kind][0], height: SIZE[kind][1], channels: 3, background: "#996633" } }).jpeg().toBuffer()).toString("base64")}`, caption: "כיתוב קצר", kind, tier: 1 as const, source: "student" });
const section = async (station: number, words: number, kind: keyof typeof SIZE | null) => ({
  station, ...CHAPTERS[station], body: [para(words, 1), para(words, 2), para(words, 3), para(words, 4)], takeaway: para(14), thread: para(12), visual: kind ? await photo(kind) : null
});
const base = { name: "דנה לוי", kita: "י׳4", dateLabel: "דצמבר 2026", lastLine: "משפט אחרון", credits: [] as string[] };
const slides = async (buf: Buffer) => Object.keys((await JSZip.loadAsync(buf)).files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length;
const closing = Array.from({ length: 6 }, (_, i) => ({ title: `כותרת ${i}`, text: para(18, i) }));

describe("booklet pages", () => {
  it("a complete booklet is 14 slides and no chapter spills, even with very long text", async () => {
    const kinds = ["wide", "portrait", "small", "mid", "strip", null, "wide", "portrait", "strip", "mid"] as const;
    const sections = await Promise.all(kinds.map((k, i) => section(i + 1, 60, k)));
    const r = await buildPptx({ ...base, sections, closing });
    expect(await slides(r.pptx)).toBe(14);
    expect(r.fit).toHaveLength(10);
    for (const f of r.fit) expect(f.overflowMm).toBe(0);
  }, 180_000);
  it("photos keep their own shape (tall and wide panels) and still no chapter spills", async () => {
    const kinds = ["wide", "portrait", "small", "mid", "wide", "portrait", "small", "mid", "wide", "portrait"] as const;
    const aspect = { wide: 0.55, mid: 0.85, portrait: 1.5, small: 1.5 } as const;
    const sections = await Promise.all(kinds.map(async (k, i) => { const sec = await section(i + 1, 60, k); return { ...sec, visual: { ...sec.visual!, aspect: aspect[k] } }; }));
    const r = await buildPptx({ ...base, sections, closing });
    expect(await slides(r.pptx)).toBe(14);
    for (const f of r.fit) expect(f.overflowMm).toBe(0);
  }, 180_000);
  it("short chapters keep the normal text size", async () => {
    const r = await buildPptx({ ...base, sections: [await section(1, 25, "wide")], closing: null });
    expect(r.fit[0].size).toBeGreaterThanOrEqual(11);
  }, 60_000);
  it("an incomplete student gets fewer, renumbered chapters and no closing page", async () => {
    const r = await buildPptx({ ...base, sections: [await section(1, 30, "strip"), await section(4, 30, null), await section(7, 30, "mid")], closing: null });
    expect(await slides(r.pptx)).toBe(2 + 3 + 1);
    expect(OPENING_LINE.length).toBeGreaterThan(10);
  }, 60_000);
  it("puts the student's words in editable text and escapes markup", async () => {
    const r = await buildPptx({ ...base, name: "<b>x</b>", sections: [{ ...(await section(1, 10, null)), takeaway: "משפט & <i>מיוחד</i>" }], closing: null });
    const zip = await JSZip.loadAsync(r.pptx);
    const xml = (await Promise.all(Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).map(f => zip.file(f)!.async("string")))).join("");
    expect(xml).toContain("משפט &amp; &lt;i&gt;מיוחד&lt;/i&gt;");
    expect(xml).not.toContain("<b>x</b>");
  }, 60_000);
});
