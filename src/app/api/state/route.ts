/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { allRows, api, checked, db, identity, json } from "@/lib/server";
import { signStudentSubmission } from "@/lib/storage-server";
import { RIDDLES } from "@/lib/riddles";
import { stationOpenForStudent } from "@/lib/rules";
export const GET = api(async req => {
  const id = await identity(req);
  const client = db();
  const [student, submissions, stations, unlocks, settings, roster, progress, summary, messages, cracks, earlyGame] = await Promise.all([
    client.from("students").select("*").eq("id", id).maybeSingle(),
    client.from("submissions").select("*").eq("student_id", id),
    client.from("stations").select("station_number,is_locked,unlocked_at,clue_released"),
    client.from("student_unlocks").select("station_number,unlocked_at").eq("student_id", id),
    client.from("app_settings").select("*").eq("id", 1).single(),
    allRows((from, to) => client.from("students").select("id,kita,xp_points").order("id").range(from, to)),
    allRows((from, to) => client.from("submissions").select("student_id,station_number").eq("ai_gatekeeper_passed", true).order("id").range(from, to)),
    client.from("final_summaries").select("*").eq("student_id", id).maybeSingle(),
    client.from("class_messages").select("kita,message"),
    client.from("code_cracks").select("station_number,kita"),
    client.from("early_games").select("released_at,resolved_at").eq("student_id", id).maybeSingle()
  ]);
  const ownKita = checked(student, true)?.kita;
  const class_message = checked(messages, true)?.find(m => m.kita === ownKita)?.message || null;
  const students = roster, passes = progress, ownUnlocks = checked(unlocks);
  const classes = ["י׳1", "י׳2", "י׳3", "י׳4"].map(kita => {
    const members = students.filter(s => s.kita === kita);
    const ids = new Set(members.map(s => s.id));
    const completed = passes.filter(p => ids.has(p.student_id));
    return { kita, total: members.length, xp: members.reduce((sum, s) => sum + s.xp_points, 0),
      completed: completed.length,
      stations: Object.fromEntries(Array.from({ length: 10 }, (_, i) =>
        [i + 1, completed.filter(p => p.station_number === i + 1).length])) };
  });
  return json({
    student: checked(student, true), submissions: await Promise.all(checked(submissions).map(signStudentSubmission)), settings: checked(settings), classes, class_message, code_cracks: checked(cracks, true) ?? [], early_game: Boolean(checked(earlyGame, true)?.released_at && !checked(earlyGame, true)?.resolved_at),
    summary: (() => {
      const own = checked(summary, true);
      if (!own) return null;
      const { ai_rubric_score: _score, ai_overall_feedback_he: _feedback, teacher_final_score: _final, ...visible } = own;
      return visible;
    })(),
    stations: checked(stations).map(s => {
      const unlocked = ownUnlocks.find(u => u.station_number === s.station_number);
      const { clue_released, ...rest } = s;
      const submitted = checked(submissions).find(p => p.station_number === s.station_number && p.ai_gatekeeper_passed);
      const stillLocked = !stationOpenForStudent({ globalLocked: s.is_locked, ownUnlockAt: clue_released ? unlocked?.unlocked_at ?? null : null, submittedAt: submitted ? (submitted.submitted_at ?? submitted.updated_at) : null });
      // The clue text is only sent once an admin has released it for this station, and only while it is still locked.
      // A code, even one entered earlier, counts only after an admin has released the clue or opened the station for everyone.
      return { ...rest, is_locked: stillLocked, unlocked_at: s.unlocked_at ?? unlocked?.unlocked_at ?? null, clue: stillLocked && clue_released ? RIDDLES[s.station_number - 1] : null, code_open: Boolean(clue_released || !s.is_locked) };
    })
  });
});
