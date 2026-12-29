/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { z } from "zod";
import { generate } from "@/lib/ai";
import { computeScore, rubricInstructions, type AiScore, type Breakdown, type ScoreInput } from "@/lib/rubric";
import type { Station } from "@/lib/types";

const rating = z.enum(["yes", "partly", "no"]);
const item = z.object({ rating, evidence: z.string().max(300) });
const scoreSchema = z.object({
  answers: z.array(z.object({ id: z.string().max(40), level: z.number().int().min(0).max(2) })).max(30),
  details: z.array(z.string().max(160)).max(30),
  source: z.object({ accurate: item, connected: item }),
  reflection: z.object({ view: item, reason: item, personal: item }),
  photo: z.object({ relevant: item, explains: item }),
  sensitive: z.boolean(), sensitivity_reason: z.string().max(400), quote: z.string().max(1000)
});
export type StationInput = ScoreInput & { source_citation_text: string; photo_caption: string };

// One AI call that fills in the rubric checklist, then the code works out the points. Staff-only.
export async function scoreStation(station: Station, input: StationInput): Promise<{
  score: number; breakdown: Breakdown; sensitive: boolean; sensitivity_reason: string; quote: string;
}> {
  const questions = station.prompt_questions.map(q => ({ id: q.id, label: q.label }));
  const verdict = await generate(`דרג בצורה פנימית משימה של תלמיד כיתה י׳ לפי המחוון שלהלן. הציון לשימוש צוות בלבד ולא יוצג לתלמיד.
הטקסט של המקור הוא תקציר עזר, לא הנוסח המלא. אל תדרג לפי השקפה, אמונה או הסכמה עם עמדה.
אל תדרג איות, דקדוק או אורך מעבר למינימום, ואל תוריד נקודות על תמלול מדיבור או על כתיבה קצרה וברורה.
העתקה מילה במילה מהמקור מותרת לחלוטין ואין להוריד עליה נקודות. ההערכה של התמונה מבוססת רק על הכיתוב, כי לא ראית את התמונה.
${rubricInstructions()}
quote חייב להיות ציטוט מדויק מתוך תשובות התלמיד, בלי שכתוב. sensitive רק אם עולה תוכן שמצריך תשומת לב של מחנך.
החזר JSON במבנה {"answers":[{"id":string,"level":0-2}],"details":[string],"source":{"accurate":{"rating":"yes|partly|no","evidence":string},"connected":{...}},"reflection":{"view":{...},"reason":{...},"personal":{...}},"photo":{"relevant":{...},"explains":{...}},"sensitive":boolean,"sensitivity_reason":string,"quote":string}. ב-answers החזר רשומה לכל אחת מהשאלות: ${JSON.stringify(questions.map(q => q.id))}.
DATA: ${JSON.stringify({ station, questions, answers: input.answers, source_citation_text: input.source_citation_text, source_own_words_text: input.source_own_words_text, takeaway_text: input.takeaway_text, photo_caption: input.photo_caption })}`, scoreSchema);
  const { score, breakdown } = computeScore(verdict as AiScore, input, questions.map(q => q.id), { noSource: station.no_source });
  return { score, breakdown, sensitive: verdict.sensitive, sensitivity_reason: verdict.sensitivity_reason, quote: verdict.quote };
}
