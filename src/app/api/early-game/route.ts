/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, HttpError, identity, json } from "@/lib/server";
import { EARLY_GAME_QUESTIONS } from "@/lib/early-game-questions";
import { EARLY_GAME } from "@/lib/rules";

// A phone needs a moment to send the answer, so the server allows a little more than the ten seconds shown on screen.
const GRACE_MS = 2500;
const ANSWER_MS = EARLY_GAME.answerSeconds * 1000;

const msSince = (iso: string | null) => iso ? Date.now() - Date.parse(iso) : 0;
const fail = async (id: string) => {
  const removed = checked(await db().rpc("resolve_early_game", { p_student: id, p_passed: false, p_penalty: EARLY_GAME.penalty }));
  return removed < 0 ? json({ status: "none" }) : json({ status: "failed", penalty: removed });
};
const asked = (index: number, questionAt: string) => json({
  status: "question", question: EARLY_GAME_QUESTIONS[index].text,
  seconds_left: Math.max(1, Math.ceil((ANSWER_MS - msSince(questionAt)) / 1000))
});

export const POST = api(async req => {
  const id = await identity(req);
  const input = await body(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("begin") }), z.object({ action: z.literal("question") }),
    z.object({ action: z.literal("answer"), year: z.string().max(12) })
  ]));
  const row = checked(await db().from("early_games").select("*").eq("student_id", id).maybeSingle(), true);
  if (!row || !row.released_at || row.resolved_at) return json({ status: "none" });
  const inProgress = row.question_at !== null && row.question_index !== null;
  // Someone who closes the app while the clock runs is out of time, not excused.
  if (inProgress && msSince(row.question_at) > ANSWER_MS + GRACE_MS) return fail(id);
  if (input.action === "begin") {
    if (inProgress) return asked(row.question_index!, row.question_at!);
    checked(await db().from("early_games").update({ shown_at: new Date().toISOString() }).eq("student_id", id).is("question_at", null), true);
    return json({ status: "read", seconds: EARLY_GAME.readSeconds });
  }
  if (input.action === "question") {
    if (inProgress) return asked(row.question_index!, row.question_at!);
    if (!row.shown_at || msSince(row.shown_at) < EARLY_GAME.readSeconds * 1000 - 1500) throw new HttpError(409, "עוד רגע.");
    const index = Math.floor(Math.random() * EARLY_GAME_QUESTIONS.length), now = new Date().toISOString();
    const started = checked(await db().from("early_games").update({ question_at: now, question_index: index }).eq("student_id", id).is("question_at", null).select("student_id"), true);
    if (!started?.length) {
      const again = checked(await db().from("early_games").select("question_at,question_index").eq("student_id", id).single());
      return asked(again.question_index!, again.question_at!);
    }
    return asked(index, now);
  }
  if (!inProgress) throw new HttpError(409, "עוד לא התחילה שאלה.");
  const correct = input.year.trim() === EARLY_GAME_QUESTIONS[row.question_index!].year;
  if (!correct) return fail(id);
  const removed = checked(await db().rpc("resolve_early_game", { p_student: id, p_passed: true, p_penalty: EARLY_GAME.penalty }));
  return json({ status: removed < 0 ? "none" : "passed", penalty: 0 });
});
