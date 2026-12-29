/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Fixed parts of every booklet: chapter titles, palette, the journey-map opening line, closing titles.
export const OPENING_LINE = "הלכתי לחפש את עם ישראל, ומצאתי אותו במרחקים שבין תחנה לתחנה. זה הסיפור של מה שקרה לי בין ודאות לספק, בין בית לשייכות.";
export const CHAPTERS: Record<number, { title: string; concept: string }> = {
  1: { title: "מי אני? (זהות)", concept: "יהודי, ישראלי ודתי · להרגיש בבית" },
  2: { title: "להרגיש בבית — זהות ופתיחות", concept: "זהות מתוך בחירה מול זהות מתוך חינוך · גאה, לא מסתיר" },
  3: { title: "מיהו ״אנחנו״? (להכיר מעבר לכותרת)", concept: "המגזר החרדי · גמילות חסדים" },
  4: { title: "המבט מלמעלה — מנהיגים שנבחרים לפי הלב", concept: "נבי סמואל · נביא ומלך · נבחרים לפי הלב" },
  5: { title: "מי אנחנו? (הפסיפס)", concept: "עם אחד, קהילות רבות · כל ישראל ערבים זה בזה" },
  6: { title: "מה אנחנו נושאים איתנו? (תורת ישראל)", concept: "תורה כחלק מהחיים · תורה, צבא וירושלים" },
  7: { title: "איפה שלושתם נפגשים? (ירושלים)", concept: "״ירושלים הבנויה כעיר שחוברה לה יחדיו״ (תהילים קכ״ב, ג׳) · עם, ארץ ותורה במקום אחד" },
  8: { title: "מה מחזיק אותנו יחד?", concept: "שנאת חינם · אהבת חינם · אחדות מול הסכמה" },
  9: { title: "ומה אם זה נשבר? (זיכרון ואחריות)", concept: "השואה · להעביר את הסיפור הלאה · הקדיש הכללי" },
  10: { title: "מה אנחנו בונים? (מדינה ומנהיגות)", concept: "הכנסת · ביקורת מול תיקון · אחדות היא לא אחידות" }
};
// Accent per chapter (by station number), as in the approved sample.
export const ACCENTS = ["#be3a2c", "#266e6e", "#17365d", "#be3a2c", "#c96f2e", "#266e6e", "#be3a2c", "#17365d", "#17365d", "#be3a2c"];
// Colour of the name plate on the cover, one per class (all taken from the cover art), with the text colours that read on it.
export type CoverTheme = { plate: string; name: string; kita: string };
export const COVER_THEMES: Record<string, CoverTheme> = {
  "י׳1": { plate: "#B14A32", name: "#FFFFFF", kita: "#F0D491" },
  "י׳2": { plate: "#D9983A", name: "#1E355A", kita: "#FFFFFF" },
  "י׳3": { plate: "#55612A", name: "#FFFFFF", kita: "#F0D491" },
  "י׳4": { plate: "#1E355A", name: "#F7ECD2", kita: "#E8B34B" }
};
export const coverTheme = (kita: string): CoverTheme => COVER_THEMES[kita] ?? COVER_THEMES["י׳4"];
export const CLOSING_TITLES = [
  "התחנה שנשארה איתי", "שני רעיונות שאני לוקח איתי", "אתגר בחברה הישראלית",
  "התפקיד שלי", "לפני ואחרי", "עם, ארץ ותורה — החיבור שלי"
] as const;

export type Visual = {
  src: string; caption: string;
  aspect?: number; // height / width of the picture as printed; falls back to the layout default
  kind: "wide" | "mid" | "portrait" | "small" | "strip";
  tier: 1 | 2 | 3 | 4;
  source: string; credit?: string;
};
export type BookletSection = {
  station: number; title: string; concept: string;
  body: string[]; takeaway: string; thread: string; visual: Visual | null;
};
export type BookletData = {
  name: string; kita: string; dateLabel: string;
  sections: BookletSection[];
  closing: ({ title: string; text: string } | null)[] | null;
  lastLine: string; credits: string[];
};

// Words that must never appear in the printed booklet (the app, production language, the Lod mosaic).
const BANNED: RegExp[] = [
  /אפליקצי/, /פלטפורמ/, /העלאה/, /העלאת/, /\bupload/i, /\bapps?\b/i, /\bapplication/i, /\bplatform/i,
  /\bcrop/i, /\bsharpen/i, /\bstock\b/i, /\brubric/i, /\btemplate/i, /\btiers?\b/i, /\bmotif/i, /\bproduction/i,
  /חיתוך/, /חידוד/, /רובריק/, /תבנית/, /מוטיב/, /(^|[^\u05D0-\u05EA])[ובהלמכש]{0,2}לוד(?![\u05D0-\u05EA])/, /\bLod\b/i
];
export function bannedHits(text: string): string[] {
  return BANNED.filter(re => re.test(text)).map(re => re.source);
}
// Sentences in a student's own words that mention the tool are dropped before the narrative is written.
const APP_SENTENCE = /אפליקצי|פלטפורמ|האתר|העליתי|העלאתי|לחצתי|הסריקה|\bapp\b|שרת/i;
export function stripAppSentences(text: string): string {
  return text.split(/(?<=[.!?״"])\s+|\n+/).filter(s => s.trim() && !APP_SENTENCE.test(s)).join(" ").trim();
}
// Non-answers that must never be turned into text.
const PLACEHOLDER = /^(לא יודע|לא יודעת|אין|אין לי|כלום|בלה|אחר|\.+|-+|\?+|x+|test|טסט)$/i;
export function usableAnswer(text: string | null | undefined): string {
  const t = stripAppSentences((text ?? "").replace(/\s+/g, " ").trim());
  if (t.length < 6 || PLACEHOLDER.test(t)) return "";
  if (new Set(t.replace(/\s/g, "")).size < 4) return "";
  return t;
}
