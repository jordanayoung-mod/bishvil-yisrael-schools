/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Station scoring rubric, version 2: a checklist inside each category. The AI answers small questions (yes / partly / no,
// a level per question, a list of concrete details); this file does all the arithmetic and the checks that need no judgment.
export const RUBRIC_VERSION = 2;
export type Category = "answers" | "detail" | "source" | "reflection" | "photo";
export const CATEGORIES: { key: Category; label: string; weight: number }[] = [
  { key: "answers", label: "עונה על השאלה", weight: 20 },
  { key: "detail", label: "פירוט ספציפי", weight: 25 },
  { key: "source", label: "שימוש במקור", weight: 20 },
  { key: "reflection", label: "התבוננות אישית", weight: 20 },
  { key: "photo", label: "תמונה וכיתוב", weight: 15 }
];
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map(c => [c.key, c.label])) as Record<Category, string>;
// Points for the number of distinct concrete details found (0 to 5 or more).
export const DETAIL_POINTS = [0, 6, 11, 16, 21, 25];

export type Rating = "yes" | "partly" | "no";
export type Item = { rating: Rating; evidence: string };
export type AiScore = {
  answers: { id: string; level: number }[];
  details: string[];
  source: { accurate: Item; connected: Item };
  reflection: { view: Item; reason: Item; personal: Item };
  photo: { relevant: Item; explains: Item };
};
export type Line = { category: Category; label: string; points: number; max: number; note: string };
export type Breakdown = { version: number; lines: Line[]; categories: Record<Category, number>; capped: string[] };
export type ScoreInput = {
  answers: Record<string, string>; takeaway_text: string; source_own_words_text: string; photo_web_url?: string | null;
};

export function rubricInstructions(): string {
  return `המחוון (כל קטגוריה היא רשימת בדיקות. אל תחשב ציון כולל):
1. answers (עונה על השאלה): לכל שאלה החזר level: 0 = חסר או לא קשור לשאלה, 1 = עונה חלקית, 2 = עונה ישירות ובשלמות.
2. details (פירוט ספציפי): רשום כל פרט קונקרטי נפרד שהתלמיד הזכיר (שם, תאריך, מקום, מספר, דוגמה או משהו שראה). כל פרט פעם אחת, בקצרה. אל תרשום אמירות כלליות.
3. source (שימוש במקור): accurate = האם התלמיד משתמש במקור במדויק. connected = האם הוא מקשר את המקור לתשובה שלו.
4. reflection (התבוננות אישית): view = האם הוא מציג עמדה. reason = האם הוא מנמק אותה. personal = האם הוא מוסיף קשר או דוגמה אישית.
5. photo (תמונה וכיתוב): relevant = האם הכיתוב רלוונטי לתמונה ולמשימה. explains = האם הכיתוב מסביר למה התמונה חשובה.
לכל בדיקה בקטגוריות 3 עד 5 החזר rating: "yes", "partly" או "no", ו-evidence: ציטוט קצר מדברי התלמיד שמצדיק את הדירוג (ריק אם "no").`;
}

const words = (value: string) => value.trim().split(/\s+/).filter(Boolean);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeScore(ai: AiScore, input: ScoreInput, questionIds: string[], opts: { noSource?: boolean } = {}): { score: number; breakdown: Breakdown } {
  const lines: Line[] = [], capped: string[] = [];
  // A "yes" needs a quote. Without one it counts as "partly".
  const rate = (item: Item, what: string): Rating => {
    if (item.rating === "yes" && !item.evidence.trim()) { capped.push(`${what}: חסר ציטוט`); return "partly"; }
    return item.rating;
  };
  const pts = (rating: Rating, max: number) => rating === "yes" ? max : rating === "partly" ? max / 2 : 0;

  // 1. Answers: each question is judged on its own; a one- or two-word answer cannot be a full answer.
  let sum = 0;
  const counts = [0, 0, 0];
  for (const id of questionIds) {
    let level = Math.min(2, Math.max(0, Math.round(ai.answers.find(a => a.id === id)?.level ?? 0)));
    if (words(input.answers[id] ?? "").length < 3 && level > 1) { level = 1; capped.push(`תשובה קצרה מאוד: ${id}`); }
    counts[level]++; sum += level;
  }
  const n = Math.max(1, questionIds.length);
  lines.push({ category: "answers", label: "תשובות לשאלות", points: round1(20 * sum / (2 * n)), max: 20,
    note: `${counts[2]} מלאות, ${counts[1]} חלקיות, ${counts[0]} חסרות מתוך ${questionIds.length}` });

  // 2. Detail: the code counts the distinct concrete details the AI listed.
  const seen = new Set<string>(), details: string[] = [];
  for (const raw of ai.details) {
    const d = raw.trim(), key = d.toLowerCase();
    if (d.length >= 2 && !seen.has(key)) { seen.add(key); details.push(d); }
  }
  let count = Math.min(5, details.length);
  const totalWords = Object.values(input.answers).reduce((t, a) => t + words(a).length, 0) + words(input.takeaway_text).length;
  if (totalWords < 20 && count > 2) { count = 2; capped.push("מעט מאוד טקסט: פירוט הוגבל"); }
  lines.push({ category: "detail", label: "פרטים קונקרטיים", points: DETAIL_POINTS[count], max: 25,
    note: `${details.length} פרטים${details.length ? `: ${details.slice(0, 6).join(" · ")}` : ""}` });

  // 3. Source. Quoting it word for word is allowed and never penalized.
  const sourceCap = words(input.source_own_words_text).length < 5;
  const source = (item: Item, label: string, what: string) => {
    let rating = rate(item, what);
    if (sourceCap && rating === "yes") { rating = "partly"; capped.push("תיבת המקור כמעט ריקה"); }
    lines.push({ category: "source", label, points: pts(rating, 10), max: 10, note: item.evidence || "—" });
  };
  if (!opts.noSource) {
    source(ai.source.accurate, "שימוש מדויק במקור", "מקור מדויק");
    source(ai.source.connected, "קישור המקור לתשובה", "קישור המקור");
  }

  // 4. Reflection.
  const reflect = (item: Item, label: string, max: number) =>
    lines.push({ category: "reflection", label, points: pts(rate(item, label), max), max, note: item.evidence || "—" });
  reflect(ai.reflection.view, "מציג עמדה", 7);
  reflect(ai.reflection.reason, "מנמק", 7);
  reflect(ai.reflection.personal, "קשר או דוגמה אישית", 6);

  // 5. Photo: whether a photo exists is decided here, because the AI never sees the photo.
  const hasPhoto = Boolean(input.photo_web_url);
  lines.push({ category: "photo", label: "יש תמונה", points: hasPhoto ? 5 : 0, max: 5, note: hasPhoto ? "✓" : "אין תמונה" });
  lines.push({ category: "photo", label: "כיתוב רלוונטי", points: hasPhoto ? pts(rate(ai.photo.relevant, "כיתוב רלוונטי"), 5) : 0, max: 5, note: ai.photo.relevant.evidence || "—" });
  lines.push({ category: "photo", label: "הכיתוב מסביר למה התמונה חשובה", points: hasPhoto ? pts(rate(ai.photo.explains, "כיתוב מסביר"), 5) : 0, max: 5, note: ai.photo.explains.evidence || "—" });

  // A field station has no source text. The other four categories (80 points) are scaled to 100 and the source lines show their share.
  if (opts.noSource) {
    const other = lines.reduce((t, l) => t + l.points, 0), share = round1(other / 80 * 10);
    lines.push({ category: "source", label: "שימוש מדויק במקור", points: share, max: 10, note: "אין מקור בתחנה זו: לפי שאר הקטגוריות" },
      { category: "source", label: "קישור המקור לתשובה", points: share, max: 10, note: "אין מקור בתחנה זו: לפי שאר הקטגוריות" });
  }
  const categories = Object.fromEntries(CATEGORIES.map(c => [c.key, round1(lines.filter(l => l.category === c.key).reduce((t, l) => t + l.points, 0))])) as Record<Category, number>;
  const score = Math.round(lines.reduce((t, l) => t + l.points, 0));
  return { score: Math.min(100, Math.max(0, score)), breakdown: { version: RUBRIC_VERSION, lines, categories, capped } };
}
