/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { after } from "next/server";
import { api, body, checked, db, ensureEditing, HttpError, identity, json, rate } from "@/lib/server";
import { generate } from "@/lib/ai";
const text = z.string().trim().min(5).max(10000);
export const POST = api(async req => {
  const id = await identity(req);
  await ensureEditing();
  await rate(`grade:${id}`, 5);
  const input = await body(req, z.object({
    q1_top_station: text, q2_two_ideas: text, q3_society_challenge: text,
    q4_my_role: text.max(250), q5_before_after: text, q6_three_pillars_essay: text
  }));
  const submissions = checked(await db().from("submissions").select("station_number,source_citation_text,source_own_words_text,answers,takeaway_text,photo_web_url,photo_caption")
    .eq("student_id", id).eq("ai_gatekeeper_passed", true));
  if (submissions.length !== 10) throw new HttpError(403, "מסיימים קודם את עשר התחנות.");
  await ensureEditing();
  // Always accepted. The rubric score is computed afterwards and is visible to staff only.
  const summary = checked(await db().from("final_summaries").upsert({
    student_id: id, ...input, ai_rubric_score: null, ai_overall_feedback_he: null
  }, { onConflict: "student_id" }).select("*").single());
  after(async () => {
    try {
      const verdict = await generate(`הערך יומן מסע לפי מחוון: source עד 25, depth עד 25, photo עד 15, personal עד 25, organization עד 10.
הערכת התיעוד מבוססת רק על נוכחות תמונה והרלוונטיות של הכיתוב, לא על איכות תמונה שלא ראית.
אל תדרג לפי דעות או אמונה. החזר {"scores":{"source":number,"depth":number,"photo":number,"personal":number,"organization":number},"feedback":string}.
DATA: ${JSON.stringify({ summary: input, submissions })}`, z.object({
        scores: z.object({ source: z.number().int().min(0).max(25), depth: z.number().int().min(0).max(25),
          photo: z.number().int().min(0).max(15), personal: z.number().int().min(0).max(25), organization: z.number().int().min(0).max(10) }),
        feedback: z.string().max(2000)
      }));
      checked(await db().from("final_summaries").update({ ai_rubric_score: verdict.scores, ai_overall_feedback_he: verdict.feedback }).eq("student_id", id), true);
    } catch (error) {
      console.error("Journal scoring skipped", error instanceof HttpError ? error.status : error instanceof Error ? error.name : "error");
    }
  });
  const { ai_rubric_score: _score, ai_overall_feedback_he: _feedback, teacher_final_score: _final, ...visible } = summary;
  return json({ summary: visible });
});
