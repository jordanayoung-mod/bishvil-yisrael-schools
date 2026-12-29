import { describe, expect, it } from "vitest";
import { CATEGORIES, computeScore, DETAIL_POINTS, type AiScore, type Item } from "./rubric";

const yes = (e = "ציטוט"): Item => ({ rating: "yes", evidence: e });
const partly = (e = "ציטוט"): Item => ({ rating: "partly", evidence: e });
const no: Item = { rating: "no", evidence: "" };
const ids = ["q1", "q2", "q3", "q4"];
const best = (): AiScore => ({
  answers: ids.map(id => ({ id, level: 2 })), details: ["תל אביב", "1948", "ההכרזה", "בן גוריון", "שדרות רוטשילד", "עוד פרט"],
  source: { accurate: yes(), connected: yes() }, reflection: { view: yes(), reason: yes(), personal: yes() }, photo: { relevant: yes(), explains: yes() }
});
const long = "זה טקסט ארוך מספיק עם הרבה מילים שונות כדי לעבור את בדיקת האורך המינימלית של המחוון הזה";
const input = { answers: Object.fromEntries(ids.map(id => [id, long])), takeaway_text: long, source_own_words_text: long, photo_web_url: "https://x/y.webp" };

describe("station rubric v2", () => {
  it("weights add up to 100 and the detail table tops out at 25", () => {
    expect(CATEGORIES.reduce((n, c) => n + c.weight, 0)).toBe(100);
    expect(DETAIL_POINTS[5]).toBe(25);
  });
  it("gives 100 for the best possible answer", () => {
    const r = computeScore(best(), input, ids);
    expect(r.score).toBe(100);
    expect(r.breakdown.categories).toEqual({ answers: 20, detail: 25, source: 20, reflection: 20, photo: 15 });
    expect(r.breakdown.capped).toEqual([]);
  });
  it("scores a field station without a source out of 100 from the other four categories", () => {
    const bare = { ...input, source_own_words_text: "-" };
    const ai = best(); ai.source = { accurate: no, connected: no };
    const r = computeScore(ai, bare, ids, { noSource: true });
    expect(r.score).toBe(100);
    expect(r.breakdown.categories).toEqual({ answers: 20, detail: 25, source: 20, reflection: 20, photo: 15 });
    const half = best(); half.reflection = { view: no, reason: no, personal: no }; half.source = { accurate: no, connected: no };
    expect(computeScore(half, bare, ids, { noSource: true }).score).toBe(75);
  });
  it("gives only the photo-present points when everything else is empty", () => {
    const empty: AiScore = { answers: [], details: [], source: { accurate: no, connected: no }, reflection: { view: no, reason: no, personal: no }, photo: { relevant: no, explains: no } };
    expect(computeScore(empty, input, ids).score).toBe(5);
    expect(computeScore(empty, { ...input, photo_web_url: null }, ids).score).toBe(0);
  });
  it("scores each question on its own", () => {
    const ai = best(); ai.answers = [{ id: "q1", level: 2 }, { id: "q2", level: 1 }, { id: "q3", level: 0 }, { id: "q4", level: 2 }];
    const r = computeScore(ai, input, ids);
    expect(r.breakdown.categories.answers).toBe(12.5);
    expect(r.breakdown.lines[0].note).toContain("2 מלאות, 1 חלקיות, 1 חסרות");
  });
  it("treats a missing question as not answered", () => {
    const ai = best(); ai.answers = [{ id: "q1", level: 2 }];
    expect(computeScore(ai, input, ids).breakdown.categories.answers).toBe(5);
  });
  it("counts distinct details, ignores repeats and blanks, and stops at 5", () => {
    const ai = best(); ai.details = ["תל אביב", "תל אביב", " ", "1948", "א"];
    const r = computeScore(ai, input, ids);
    expect(r.breakdown.categories.detail).toBe(DETAIL_POINTS[2]);
  });
  it("gives finer steps than whole levels", () => {
    const ai = best(); ai.details = ["א1", "ב2", "ג3"];
    expect(computeScore(ai, input, ids).breakdown.categories.detail).toBe(16);
    ai.details.push("ד4");
    expect(computeScore(ai, input, ids).breakdown.categories.detail).toBe(21);
  });
  it("counts a partly as half points", () => {
    const ai = best(); ai.reflection = { view: partly(), reason: partly(), personal: partly() };
    expect(computeScore(ai, input, ids).breakdown.categories.reflection).toBe(10);
  });
  it("downgrades a yes with no quote to partly", () => {
    const ai = best(); ai.source.accurate = yes("");
    const r = computeScore(ai, input, ids);
    expect(r.breakdown.categories.source).toBe(15);
    expect(r.breakdown.capped.length).toBe(1);
  });
  it("limits a one-word answer to a partial answer", () => {
    const short = { ...input, answers: { ...input.answers, q1: "כן" } };
    expect(computeScore(best(), short, ids).breakdown.categories.answers).toBe(17.5);
  });
  it("limits the detail count when there is almost no text", () => {
    const tiny = { answers: Object.fromEntries(ids.map(id => [id, "כן כן כן"])), takeaway_text: "קצר", source_own_words_text: long, photo_web_url: "u" };
    expect(computeScore(best(), tiny, ids).breakdown.categories.detail).toBe(DETAIL_POINTS[2]);
  });
  it("never penalizes copying the source word for word", () => {
    const copy = { ...input, source_own_words_text: long };
    expect(computeScore(best(), copy, ids).breakdown.categories.source).toBe(20);
  });
  it("limits a nearly empty source box to partly", () => {
    expect(computeScore(best(), { ...input, source_own_words_text: "קצר" }, ids).breakdown.categories.source).toBe(10);
  });
  it("ignores photo ratings when there is no photo", () => {
    expect(computeScore(best(), { ...input, photo_web_url: null }, ids).breakdown.categories.photo).toBe(0);
  });
});
