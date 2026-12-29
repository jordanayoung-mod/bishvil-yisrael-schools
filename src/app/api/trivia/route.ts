/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, ensureEditing, HttpError, identity, json, rate } from "@/lib/server";
export const GET = api(async req => {
  const id = await identity(req);
  const n = Number(new URL(req.url).searchParams.get("station"));
  if (!Number.isInteger(n) || n < 1 || n > 10) throw new HttpError(400, "תחנה לא תקינה.");
  const submission = checked(await db().from("submissions").select("ai_gatekeeper_passed,trivia_attempted").eq("student_id", id).eq("station_number", n).maybeSingle(), true);
  if (!submission?.ai_gatekeeper_passed || submission.trivia_attempted) throw new HttpError(409, "הדו־קרב אינו זמין.");
  const { speed_trivia } = checked(await db().from("stations").select("speed_trivia").eq("station_number", n).single());
  return json({ question: speed_trivia.question, options: [...speed_trivia.options].sort(() => Math.random() - 0.5) });
});
export const POST = api(async req => {
  const id = await identity(req);
  await ensureEditing();
  await rate(`trivia:${id}`, 30);
  const input = await body(req, z.object({ station_number: z.number().int().min(1).max(10), answer: z.string().max(300) }));
  return json(checked(await db().rpc("attempt_trivia", { p_student: id, p_station: input.station_number, p_answer: input.answer })));
});
