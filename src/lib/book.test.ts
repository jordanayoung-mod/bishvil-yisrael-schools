import { describe, expect, it } from "vitest";
import { csvCell, selectBookQuotes } from "./book";
import type { Student, Submission } from "./types";
const student = (id: string): Student => ({ id, full_name: id, kita: "י׳1", xp_points: 0, mvp_count: 0, streak_count: 0, titles: [] });
const submission = (id: string, n: number, sensitive = false): Submission => ({
  id: `${id}-${n}`, student_id: id, station_number: n, source_citation_text: "", source_own_words_text: "",
  answers: {}, takeaway_text: `תובנה אישית של ${id}`, photo_web_url: "", photo_print_url: "", photo_caption: "",
  ai_gatekeeper_passed: true, ai_headline_he: "", ai_praise_he: "", ai_missing_prompts: [], xp_earned: 100,
  status: "passed", is_first_wave: false, is_stop_mvp: false, trivia_solved: false,
  teacher_flagged: sensitive, flag_reason_he: sensitive ? "רגיש" : null, best_quote_he: null
});
describe("inclusive book selection", () => {
  it("represents students with limited station choices before filling popular stops", () => {
    const students = Array.from({ length: 10 }, (_, i) => student(`s${i}`));
    const work = students.flatMap((s, i) => i < 6 ? [submission(s.id, 1)] : [submission(s.id, 1), submission(s.id, 2)]);
    const result = selectBookQuotes(students, work);
    expect(result.represented.size).toBe(10);
    expect(result.unavailable).toEqual([]);
    expect(result.buckets.get(1)).toHaveLength(6);
    expect(result.buckets.get(2)!.some(q => q.student_id === "s9")).toBe(true);
  });
  it("never silently omits students or publishes resolved sensitive content", () => {
    const sensitive = { ...submission("s1", 1, true), teacher_flagged: false };
    const result = selectBookQuotes([student("s1"), student("s2")], [sensitive, submission("s2", 2)]);
    expect(result.unavailable).toEqual(["s1"]);
    expect(result.represented.has("s1")).toBe(false);
  });
  it("uses overflow pages instead of dropping the seventh student", () => {
    const students = Array.from({ length: 7 }, (_, i) => student(`s${i}`));
    const result = selectBookQuotes(students, students.map(s => submission(s.id, 1)));
    expect(result.buckets.get(1)).toHaveLength(6);
    expect(result.extra).toHaveLength(1);
    expect(result.represented.size).toBe(7);
  });
});
describe("Excel-safe gradebook", () => {
  it("escapes quotes, newlines and formula injection including leading whitespace", () => {
    expect(csvCell('אבי "כהן"')).toBe('"אבי ""כהן"""');
    expect(csvCell(" =HYPERLINK(1)")).toBe('"\' =HYPERLINK(1)"');
    expect(csvCell(0)).toBe('"0"');
  });
});
