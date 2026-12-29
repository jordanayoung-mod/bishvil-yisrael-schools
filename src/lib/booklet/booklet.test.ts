import { describe, expect, it } from "vitest";
import { bannedHits, CHAPTERS, stripAppSentences, usableAnswer } from "./content";
import { groundedRatio, validateChapter, plainChapter, chapterPrompt, type ChapterInput } from "./narrative";

const chapter = (over: Partial<ChapterInput> = {}): ChapterInput => ({
  station: 2, qa: [{ question: "מה למדת?", answer: "בהתחלה חשבתי שתל אביב רחוקה ממני, אבל בשדרות רוטשילד הרגשתי בבית ופגשתי אנשים שונים" }],
  source: "", ownWords: "הספר של הרצל מדבר על ארץ ישנה חדשה", takeaway: "כל אחד יש לו דעה משלו וצריך לקבל את כולם", caption: "הספר של הרצל", nextTitle: CHAPTERS[3].title, ...over
});

describe("printed-text rules", () => {
  it("flags the app, production words and the Lod mosaic", () => {
    for (const bad of ["נכנסתי לאפליקציה", "הפלטפורמה", "I used the app", "stock photo", "crop", "מוזאיקה בלוד.", "Lod mosaic", "tier 1", "תבנית"])
      expect(bannedHits(bad).length, bad).toBeGreaterThan(0);
    expect(bannedHits("ירושלים, שדרות רוטשילד והכותל")).toEqual([]);
  });
  it("drops sentences about the tool from a student's own words", () => {
    expect(stripAppSentences("הלכנו לשוק. העליתי תמונה לאפליקציה. היה כיף.")).toBe("הלכנו לשוק. היה כיף.");
  });
  it("excludes placeholders and gibberish", () => {
    for (const bad of ["לא יודע", "אין", "...", "aaaaaaaa", "xx", "", null, undefined]) expect(usableAnswer(bad as string)).toBe("");
    expect(usableAnswer("  הכותל מחבר את כולנו  ")).toBe("הכותל מחבר את כולנו");
  });
});

describe("chapter writing guardrails", () => {
  it("accepts a chapter built from the student's words", () => {
    const r = { body: ["בהתחלה חשבתי שתל אביב רחוקה ממני, אבל בשדרות רוטשילד הרגשתי בבית. פגשתי אנשים שונים."], thread: "ומה קורה כשאני פוגש אנשים שונים ממני?" };
    expect(validateChapter(r, chapter())).toEqual([]);
  });
  it("rejects invented content, banned words and over-long text", () => {
    const invented = { body: ["הטיול לצפת היה מרגש מאוד והדריך אותנו ללמוד על קבלה ועל חסידות ברוח הגדולה של האר״י הקדוש בבית הכנסת העתיק."], thread: "והלאה לצפת הקסומה והמיוחדת" };
    expect(validateChapter(invented, chapter()).join()).toMatch(/not grounded/);
    expect(validateChapter({ body: ["נכנסתי לאפליקציה והעליתי תמונה של הספר של הרצל בשדרות רוטשילד."], thread: "ומה עוד קורה בשדרות רוטשילד?" }, chapter()).join()).toMatch(/banned/);
    expect(validateChapter({ body: [("בשדרות רוטשילד הרגשתי בבית ופגשתי אנשים שונים. ").repeat(40)], thread: "ומה עוד קורה בשדרות?" }, chapter()).join()).toMatch(/too long/);
  });
  it("measures how much of the text comes from the student", () => {
    expect(groundedRatio("שדרות רוטשילד הרגשתי בבית פגשתי אנשים שונים", chapter())).toBeGreaterThan(0.8);
    expect(groundedRatio("הקבלה והחסידות בצפת העתיקה מרגשות מאוד", chapter())).toBeLessThan(0.3);
  });
  it("prints thin chapters from the student's own words, never padded", () => {
    const p = plainChapter(chapter({ qa: [{ question: "q", answer: "הכותל מחבר אותנו" }], ownWords: "" }))!;
    expect(p.body).toEqual(["הכותל מחבר אותנו"]);
    expect(plainChapter(chapter({ qa: [], ownWords: "" }))).toBeNull();
  });
  it("tells the model to stay inside the student's words and never mention the tool", () => {
    const prompt = chapterPrompt(chapter());
    expect(prompt).toContain("אל תמציא");
    expect(prompt).toContain("אל תזכיר אפליקציה");
    expect(prompt).toContain("DATA:");
  });
});
