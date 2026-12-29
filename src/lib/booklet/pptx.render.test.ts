import { describe, expect, it, vi } from "vitest";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
vi.mock("server-only", () => ({}));

// Builds a full PowerPoint booklet from a local fixture (set BOOKLET_FIXTURE) and writes it to BOOKLET_OUT. Skipped without a fixture.
const fixture = process.env.BOOKLET_FIXTURE && existsSync(process.env.BOOKLET_FIXTURE) ? JSON.parse(readFileSync(process.env.BOOKLET_FIXTURE, "utf8")) : null;
describe.skipIf(!fixture)("booklet pptx", () => {
  it("builds a PowerPoint file", async () => {
    const { CHAPTERS, CLOSING_TITLES } = await import("./content");
    const { buildPptx } = await import("./pptx");
    const { SIZE } = await import("./photos");
    const sharp = (await import("sharp")).default;
    const kinds = ["strip", "small", "wide", "strip", "mid", "strip", "portrait", "strip", "none", "portrait"] as const;
    const sections = await Promise.all(fixture.sections.map(async (s: { body: string[]; takeaway: string; thread: string }, i: number) => {
      const kind = kinds[i];
      const visual = kind === "none" ? null : { src: `data:image/jpeg;base64,${(await sharp(`src/booklet/assets/banner-0${(i % 9) + 1}.jpg`).resize(SIZE[kind][0], SIZE[kind][1], { fit: "cover" }).jpeg({ quality: 80 }).toBuffer()).toString("base64")}`, caption: "כיתוב לדוגמה של התלמיד — מה שרואים בתמונה.", kind, tier: 1 as const, source: "student" };
      return { station: i + 1, ...CHAPTERS[i + 1], body: s.body, takeaway: s.takeaway, thread: s.thread, visual };
    }));
    const closing = fixture.closing.map(([, text]: [string, string], i: number) => ({ title: CLOSING_TITLES[i], text }));
    const { pptx, fit } = await buildPptx({ name: "דנה לוי", kita: "י׳4", dateLabel: "דצמבר 2026", sections, closing, lastLine: sections[0].takeaway, credits: [] });
    if (process.env.BOOKLET_OUT) writeFileSync(process.env.BOOKLET_OUT, pptx);
    console.log("FIT", JSON.stringify(fit));
    expect(pptx.length).toBeGreaterThan(10_000);
  }, 180_000);
});
