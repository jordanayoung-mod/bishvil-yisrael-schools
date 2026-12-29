/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, ensureEditing, HttpError, identity, json, rate, safeEqual } from "@/lib/server";
import { CODE_CRACK_BONUS } from "@/lib/rules";
export const POST = api(async req => {
  const id = await identity(req);
  await ensureEditing();
  await rate(`unlock:${id}`, 15, 900);
  const { station_number, pin } = await body(req, z.object({ station_number: z.number().int().min(1).max(10), pin: z.string().regex(/^\d{4}$/) }));
  const station = checked(await db().from("stations").select("unlock_code,is_locked,clue_released").eq("station_number", station_number).single());
  // A code is accepted only after an admin has released the clue (or opened the station). Until then no code works, even the right one.
  if (station.is_locked && !station.clue_released) throw new HttpError(403, "התחנה עוד לא נפתחה. היא תיפתח כשהמחנך יאשר.");
  if (!safeEqual(pin, station.unlock_code)) throw new HttpError(403, "זה לא הקוד של התחנה. בדוק עם המחנך.");
  // A station the student already submitted is closed for them. Entering the code again reopens it from this moment.
  // Before a submission the first unlock time is kept, because the first-wave bonus is measured from it.
  const passed = checked(await db().from("submissions").select("id").eq("student_id", id).eq("station_number", station_number).eq("ai_gatekeeper_passed", true).maybeSingle(), true);
  if (passed) checked(await db().from("student_unlocks").upsert({ student_id: id, station_number, unlocked_at: new Date().toISOString() }, { onConflict: "student_id,station_number" }), true);
  else checked(await db().from("student_unlocks").upsert({ student_id: id, station_number }, { onConflict: "student_id,station_number", ignoreDuplicates: true }), true);
  // The first class to open a still-locked station with the code wins a bonus for every student in that class.
  const crackBonus = checked(await db().rpc("award_code_crack", { p_student: id, p_station: station_number, p_bonus: CODE_CRACK_BONUS }));
  return json({ ok: true, crack_bonus: crackBonus ? CODE_CRACK_BONUS : 0 });
});
