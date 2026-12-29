/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { bannedHits, CHAPTERS, usableAnswer } from "./content";

export const PROMPT_VERSION = "2026-12-24.2";
export const MAX_WORDS = 230; // hard cap per chapter, nothing else shortens a chapter
export type ChapterInput = {
  station: number;
  qa: { question: string; answer: string }[];
  source: string; ownWords: string; takeaway: string; caption: string;
  nextTitle: string | null; startingSelf?: string; before_after?: string;
};
export const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
export const inputWords = (c: ChapterInput) => wordCount([...c.qa.map(q => q.answer), c.source, c.ownWords, c.takeaway, c.caption].join(" "));

export const chapterSchema = z.object({
  body: z.array(z.string().min(20).max(1400)).min(1).max(4),
  thread: z.string().min(8).max(240)
});

export function chapterPrompt(c: ChapterInput, extra = ""): string {
  const ch = CHAPTERS[c.station];
  const max = MAX_WORDS;
  return `כתוב פרק אחד בחוברת אישית של תלמיד כיתה י׳, בגוף ראשון, בקולו של התלמיד עצמו. הפרק מתבסס אך ורק על החומר שב-DATA, שכתב התלמיד בעצמו.
כללים מחייבים:
1. אל תמציא עובדות, ציטוטים, סצנות, רגשות, אנשים, מקומות או מסקנות שלא כתובים ב-DATA. אם חסר חומר, כתוב פרק קצר יותר. עדיף פרק קצר ואמיתי מפרק ארוך ומלא.
2. שמור על אוצר המילים והקצב של התלמיד. עריכה קלה בלבד: חבר משפטים, הסר חזרות, תקן שוטף. אל תשדרג לשפה של מבוגרים.
2א. השתמש במילים של התלמיד עצמו ככל האפשר: הצמד לניסוח המקורי שלו, ושמור רשמים, סיפורים אישיים, רגעים מסוימים, בדיחות והפתעות כפי שכתב אותם. אם משפט שלו צריך ניסוח מחדש קל כדי שיזרום או ייכנס לפרק, מותר לנסח אותו מחדש מעט, בלי לשנות את מה שהוא אומר ובלי להוסיף דבר. אל תוריד הסברים כלליים שהתלמיד כתב, ואל תקצר אותם מעבר למה שנדרש כדי לעמוד באורך.
3. ספֵּר כרצף אחד, בלי כותרות, בלי רשימות ובלי תוויות של שאלה ותשובה, עם מילות קישור מתוך הניסוח של התלמיד ("בהתחלה חשבתי", "אבל אז").
4. מבנה: סצנה קצרה מתוך החומר, המקור או האדם או המקום שפגש במילותיו, המתח או הספק (אל תחליק ספק שהתלמיד השאיר פתוח), מה השתנה במחשבתו ושם המושג "${ch.title}" במילים של התלמיד קודם. אל תכתוב את המשפט שנשאר איתי (takeaway), הוא יודפס בנפרד.
5. ספקות, שעמום וחוסר הסכמה נשארים. אם לא השתנה דבר, כתוב זאת.
6. אורך: עד ${max} מילים בסך הכול, ב-1 עד 3 פסקאות. זה תקרה ולא יעד: אל תקצר פרק שנכנס בתקרה, ואל תמלא אותו מעבר לחומר שיש.
7. אל תזכיר אפליקציה, אתר, העלאה, צילום מסך, תהליך הפקה או חוברת. הפרק הוא על המסע בלבד.
8. thread: משפט אחד קצר בגוף ראשון בסוף הפרק, שמעביר חוט (שאלה או דימוי שעלה אצל התלמיד) אל הפרק הבא${c.nextTitle ? `, "${c.nextTitle}"` : ". זה הפרק האחרון, לכן חזור לשאלת הפתיחה ולמה שזז"}. גם הוא רק מתוך החומר.
${extra}
החזר JSON בלבד: {"body":["פסקה","פסקה"],"thread":"משפט"}
DATA: ${JSON.stringify({
    chapter: ch.title, concept: ch.concept, answers: c.qa, source_text: c.source, source_in_student_words: c.ownWords,
    takeaway: c.takeaway, photo_caption: c.caption,
    ...(c.startingSelf ? { student_starting_self_definition: c.startingSelf } : {}),
    ...(c.before_after ? { student_before_and_after: c.before_after } : {})
  })}`;
}

const strip = (w: string) => w.replace(/[^\u05D0-\u05EAa-z0-9]/gi, "").replace(/^[ובהלמכש]{1,2}(?=.{3})/, "");
const tokens = (t: string) => t.split(/\s+/).map(strip).filter(w => w.length >= 4);
export function groundedRatio(output: string, c: ChapterInput): number {
  const known = new Set(tokens([...c.qa.map(q => q.answer), c.source, c.ownWords, c.takeaway, c.caption, c.startingSelf ?? "", c.before_after ?? "",
    CHAPTERS[c.station].title, CHAPTERS[c.station].concept, c.nextTitle ?? ""].join(" ")));
  const out = tokens(output);
  return out.length ? out.filter(w => known.has(w)).length / out.length : 1;
}

// Everything a generated chapter must pass before it is printed. Returns the reasons it fails (empty = ok).
export function validateChapter(r: z.infer<typeof chapterSchema>, c: ChapterInput): string[] {
  const text = [...r.body, r.thread].join("\n");
  const problems: string[] = [];
  const hits = bannedHits(text);
  if (hits.length) problems.push(`banned terms: ${hits.join(", ")}`);
  const words = r.body.reduce((n, p) => n + wordCount(p), 0);
  const max = MAX_WORDS;
  if (words > max) problems.push(`too long: ${words} > ${max}`);
  if (/[A-Za-z]{4,}/.test(text.replace(/https?:\S+/g, ""))) problems.push("latin text");
  if (!/[\u05D0-\u05EA]/.test(text)) problems.push("not hebrew");
  if (c.takeaway && r.body.some(p => p.includes(c.takeaway) && c.takeaway.length > 20)) problems.push("repeats the takeaway");
  const g = groundedRatio(text, c);
  if (g < 0.55) problems.push(`not grounded in the student's words (${g.toFixed(2)})`);
  return problems;
}

// A chapter with almost no material is printed from the student's own words, never padded by the model.
export function plainChapter(c: ChapterInput): { body: string[]; thread: string } | null {
  const parts = [...c.qa.map(q => q.answer), c.ownWords].filter(Boolean);
  if (!parts.length) return null;
  return { body: [parts.join(" ").slice(0, 900)], thread: c.nextTitle ? `ומה יש בהמשך? ${c.nextTitle}.` : "ומה נשאר לי עכשיו?" };
}
export { usableAnswer };
