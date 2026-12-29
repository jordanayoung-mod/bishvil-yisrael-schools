/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { allRows, api, body, checked, classOf, db, HttpError, json, requireAdmin, teacher, type Access } from "@/lib/server";
import { deleteMedia, signSubmission } from "@/lib/storage-server";
import { scoreStation } from "@/lib/scoring";
import { RUBRIC_VERSION } from "@/lib/rubric";
import { STATIONS } from "@/lib/stations";
import { MVP_CATEGORIES } from "@/lib/rules";
import { sendPush, subscriberCount, type PushMessage } from "@/lib/push";
import { KITOT } from "@/lib/types";

// A class teacher may only touch students of their own class. Admins may touch everyone.
async function assertStudentsAllowed(access: Access, studentIds: string[]) {
  const kita = classOf(access);
  if (!kita || !studentIds.length) return;
  const rows = checked(await db().from("students").select("id,kita").in("id", studentIds), true) ?? [];
  if (rows.length !== new Set(studentIds).size || rows.some(s => s.kita !== kita)) throw new HttpError(403, "אפשר לטפל רק בתלמידים מהכיתה שלך.");
}

export const GET = api(async () => {
  const access = await teacher();
  const kita = classOf(access);
  const client = db();
  const students = await allRows((from, to) => {
    const query = client.from("students").select("*").order("id");
    return (kita ? query.eq("kita", kita) : query).range(from, to);
  });
  const ids = students.map(s => s.id);
  // Every class's points, for the race board. Class teachers see all four classes here, the same as students do in the app.
  const roster = await allRows((from, to) => client.from("students").select("id,kita,xp_points").order("id").range(from, to));
  const classXp = KITOT.map(kita => { const members = roster.filter(s => s.kita === kita); return { kita, total: members.length, xp: members.reduce((sum, s) => sum + s.xp_points, 0) }; });
  const scoped = !kita || ids.length > 0;
  const [submissions, summaries, unlocks, stations, settings, messages, plans, cracks, practice, earlyGames] = await Promise.all([
    !scoped ? [] : allRows((from, to) => { const q = client.from("submissions").select("*").order("id"); return (kita ? q.in("student_id", ids) : q).range(from, to); }),
    !scoped ? [] : allRows((from, to) => { const q = client.from("final_summaries").select("*").order("id"); return (kita ? q.in("student_id", ids) : q).range(from, to); }),
    !scoped ? [] : allRows((from, to) => { const q = client.from("student_unlocks").select("*").order("unlocked_at"); return (kita ? q.in("student_id", ids) : q).range(from, to); }),
    client.from("stations").select("*").order("station_number"),
    client.from("app_settings").select("*").eq("id", 1).single(),
    client.from("class_messages").select("*"),
    client.from("daily_plans").select("*"),
    client.from("code_cracks").select("*"),
    !scoped ? [] : allRows((from, to) => { const q = client.from("practice_submissions").select("student_id,updated_at,answers,photo_web_url,photo_print_url,photo_caption").order("student_id"); return (kita ? q.in("student_id", ids) : q).range(from, to); }),
    // Only the admin sees who the early-entry game is set up for.
    kita ? [] : allRows((from, to) => client.from("early_games").select("student_id,released_at,resolved_at,passed,penalty_xp").order("student_id").range(from, to))
  ]);
  // Class teachers never see station codes or trivia answers: only admins open stations.
  const stationRows = checked(stations).map(s => kita ? { ...s, unlock_code: undefined, speed_trivia: undefined } : s);
  const classMessages = (checked(messages, true) ?? []).filter(m => !kita || m.kita === kita);
  // The rubric breakdown stays in the database and never reaches the browser.
  return json({ students, submissions: await Promise.all(submissions.map(async s => { const { score_breakdown: _hidden, ...rest } = await signSubmission(s); return rest; })), stations: stationRows,
    summaries, settings: checked(settings), unlocks, classMessages, plans: checked(plans, true) ?? [], codeCracks: checked(cracks, true) ?? [], practice: await Promise.all(practice.map(signSubmission)), early_games: earlyGames, class_xp: classXp, subscribers: await subscriberCount(kita ? ids : undefined),
    access: { role: access.role, kita } });
});
export const maxDuration = 60;
export const POST = api(async req => {
  const access = await teacher();
  const input = await body(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("unlock"), station_number: z.number().int().min(1).max(10) }),
    z.object({ action: z.literal("settings"), shabbat_mode_active: z.boolean(), broadcast_message_he: z.string().max(500), send_push: z.boolean().default(false) }),
    z.object({ action: z.literal("class_message"), kita: z.enum(KITOT).optional(), message: z.string().max(500), send_push: z.boolean().default(false) }),
    z.object({ action: z.literal("score"), student_id: z.string().uuid(), score: z.number().int().min(0).max(100) }),
    z.object({ action: z.literal("resolve"), submission_id: z.string().uuid() }),
    z.object({ action: z.literal("mvp"), submission_ids: z.array(z.string().uuid()).max(100).default([]), award: z.boolean(), category: z.enum(MVP_CATEGORIES).nullable().optional(),
      // Students with no entry yet for this station: the teacher may still recognise them.
      new_students: z.array(z.string().uuid()).max(100).default([]), station_number: z.number().int().min(1).max(10).optional() }),
    z.object({ action: z.literal("delete_students"), student_ids: z.array(z.string().uuid()).min(1).max(50) }),
    z.object({ action: z.literal("clue"), station_number: z.number().int().min(1).max(10), released: z.boolean() }),
    z.object({ action: z.literal("rescore") }),
    z.object({ action: z.literal("race_teaser") }),
    z.object({ action: z.literal("early_game_start") }),
    z.object({ action: z.literal("golden"), minutes: z.number().int().min(0).max(270) }),
    z.object({ action: z.literal("plan"), day: z.string().regex(/^2026-12-\d{2}$/), audience: z.enum(["admin", "teacher"]), items: z.array(z.string().trim().min(1).max(400)).max(20).nullable() })
  ]));
  let push: { sent: number; failed: number } | null = null;
  let rescore: { done: number; remaining: number } | null = null;
  // A failed notification must never undo the change the teacher just saved.
  const notify = async (message: PushMessage, studentIds?: string[]) => {
    try { return await sendPush(message, studentIds); } catch { return { sent: 0, failed: -1 }; }
  };
  const touchSettings = async () => checked(await db().from("app_settings").update({ updated_at: new Date().toISOString() }).eq("id", 1), true);
  if (input.action === "unlock") {
    requireAdmin(access);
    // Preserve the original timestamp: repeated clicks must not reset First Wave.
    checked(await db().from("stations").update({ is_locked: false, unlocked_at: new Date().toISOString() })
      .eq("station_number", input.station_number).eq("is_locked", true), true);
    checked(await db().from("app_settings").update({ active_station_number: input.station_number, updated_at: new Date().toISOString() }).eq("id", 1), true);
  } else if (input.action === "settings") {
    requireAdmin(access);
    checked(await db().from("app_settings").update({
      shabbat_mode_active: input.shabbat_mode_active, broadcast_message_he: input.broadcast_message_he,
      updated_at: new Date().toISOString()
    }).eq("id", 1), true);
    if (input.send_push && input.broadcast_message_he.trim()) push = await notify({ title: "הודעה מהשטח", body: input.broadcast_message_he.trim() });
  } else if (input.action === "class_message") {
    const kita = classOf(access) ?? input.kita;
    if (!kita) throw new HttpError(400, "יש לבחור כיתה.");
    const text = input.message.trim();
    checked(await db().from("class_messages").upsert({ kita, message: text, updated_at: new Date().toISOString() }, { onConflict: "kita" }), true);
    await touchSettings();
    if (input.send_push && text) {
      const members = checked(await db().from("students").select("id").eq("kita", kita), true) ?? [];
      push = await notify({ title: `הודעה לכיתה ${kita}`, body: text }, members.map(m => m.id));
    }
  } else if (input.action === "score") {
    await assertStudentsAllowed(access, [input.student_id]);
    checked(await db().from("final_summaries").update({ teacher_final_score: input.score }).eq("student_id", input.student_id).select("id").single());
  } else if (input.action === "mvp") {
    if (!input.submission_ids.length && !input.new_students.length) throw new HttpError(400, "לא נבחרו תלמידים.");
    if (input.new_students.length && (!input.award || !input.station_number)) throw new HttpError(400, "חסרה תחנה.");
    const owners = input.submission_ids.length ? checked(await db().from("submissions").select("id,student_id,is_stop_mvp").in("id", input.submission_ids), true) ?? [] : [];
    if (owners.length !== new Set(input.submission_ids).size) throw new HttpError(404, "הנתונים המבוקשים לא נמצאו.");
    await assertStudentsAllowed(access, [...owners.map(o => o.student_id), ...input.new_students]);
    // Sequential on purpose: each call locks its own row and updates the student's count atomically.
    // Students who are not already MVP for that station get a push once the award goes through.
    const toNotify = input.award ? owners.filter(o => !o.is_stop_mvp).map(o => o.student_id) : [];
    if (input.award && input.new_students.length) {
      const existing = checked(await db().from("submissions").select("student_id").in("student_id", input.new_students).eq("station_number", input.station_number as number).eq("is_stop_mvp", true), true) ?? [];
      toNotify.push(...input.new_students.filter(id => !existing.some(e => e.student_id === id)));
    }
    for (const submission of input.submission_ids)
      checked(await db().rpc("set_mvp", { p_submission: submission, p_award: input.award, p_category: input.category ?? null }), true);
    for (const student of input.new_students)
      checked(await db().rpc("award_mvp_to_student", { p_student: student, p_station: input.station_number as number, p_category: input.category ?? null }), true);
    if (toNotify.length) push = await notify({ title: "🔥 MVP של התחנה!", body: "המורה בחרה אותך כ-MVP. כנסו לראות מה קרה.", url: "/" }, [...new Set(toNotify)]);
  } else if (input.action === "plan") {
    // Admin only. items = null puts the built-in plan back for that day and audience.
    requireAdmin(access);
    const row = input.audience === "admin" ? { admin_items: input.items } : { teacher_items: input.items };
    checked(await db().from("daily_plans").upsert({ day: input.day, ...row, updated_at: new Date().toISOString() }, { onConflict: "day" }), true);
  } else if (input.action === "delete_students") {
    // Admin only and permanent: removes the login, the profile, every submission and the stored photos.
    requireAdmin(access);
    const ids = [...new Set(input.student_ids)];
    const subs = checked(await db().from("submissions").select("photo_web_url,photo_print_url,side_quest_media_url,side_media_urls").in("student_id", ids), true) ?? [];
    const urls = subs.flatMap(s => [s.photo_web_url, s.photo_print_url, s.side_quest_media_url, ...(Array.isArray(s.side_media_urls) ? s.side_media_urls : [])]).filter((u): u is string => typeof u === "string" && !!u);
    try { await deleteMedia(urls); } catch { /* the accounts are still removed; leftover files are unreachable without a link */ }
    for (const id of ids) {
      const { error } = await db().auth.admin.deleteUser(id);
      if (error && !/not.?found/i.test(error.message)) throw new HttpError(500, "המחיקה נכשלה.");
      checked(await db().from("students").delete().eq("id", id), true);
    }
  } else if (input.action === "clue") {
    // Admin only: a station's clue is hidden from students until an admin releases it.
    requireAdmin(access);
    checked(await db().from("stations").update({ clue_released: input.released }).eq("station_number", input.station_number), true);
    await touchSettings();
  } else if (input.action === "rescore") {
    // Admin only: re-scores finished stations with the current rubric. Handles a small batch per press; the dashboard repeats it.
    requireAdmin(access);
    const marks = await allRows((from, to) => db().from("submissions").select("id,score_breakdown").eq("ai_gatekeeper_passed", true).order("id").range(from, to));
    const pending = marks.filter(m => (m.score_breakdown as { version?: number } | null)?.version !== RUBRIC_VERSION).map(m => m.id);
    const batch = pending.slice(0, 12);
    const rows = batch.length ? checked(await db().from("submissions").select("*").in("id", batch), true) ?? [] : [];
    let done = 0;
    for (let i = 0; i < rows.length; i += 4) {
      await Promise.all(rows.slice(i, i + 4).map(async row => {
        const station = STATIONS[row.station_number - 1];
        if (!station) return;
        try {
          const result = await scoreStation(station, row);
          checked(await db().from("submissions").update({ quality_score: result.score, score_breakdown: result.breakdown }).eq("id", row.id), true);
          done++;
        } catch { /* left for the next press */ }
      }));
    }
    rescore = { done, remaining: Math.max(0, pending.length - done) };
  } else if (input.action === "early_game_start") {
    requireAdmin(access);
    // Starts the game for everyone on the list who has not already been given it. Closed games stay closed.
    const started = checked(await db().from("early_games").update({ released_at: new Date().toISOString() }).is("released_at", null).select("student_id"), true) ?? [];
    // The same moment, a notification to just those students' phones (the ones that turned notifications on).
    if (started.length) push = await notify({ title: "🚪 התגנבתם מוקדם", body: "כדי לשמור על הנקודות הנוספות שלכם צריך לעבוד בשבילן. פתחו את האפליקציה עכשיו." }, started.map(r => r.student_id));
    return json({ ok: true, push, rescore: null, early_started: started.length });
  } else if (input.action === "race_teaser") {
    requireAdmin(access);
    checked(await db().from("app_settings").update({ race_teaser_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", 1), true);
    push = await notify({ title: "🏆 מירוץ הכיתות התחיל", body: "הכיתה עם ממוצע ה־XP הגבוה ביותר לתלמיד זוכה בפרס כיתתי בסוף המסע. מי מובילה? לחצו לראות." });
  } else if (input.action === "golden") {
    requireAdmin(access);
    checked(await db().from("app_settings").update({
      golden_until: input.minutes ? new Date(Date.now() + input.minutes * 60_000).toISOString() : null,
      updated_at: new Date().toISOString()
    }).eq("id", 1), true);
    if (input.minutes) push = await notify({ title: "⚡ שעת זהב!", body: `בשעה הקרובה כל הגשה מקבלת +100 נקודות. כנסו למסע עכשיו (עד ${input.minutes} דקות).` });
  } else {
    const owner = checked(await db().from("submissions").select("student_id").eq("id", input.submission_id).single());
    await assertStudentsAllowed(access, [owner.student_id]);
    checked(await db().from("submissions").update({ teacher_flagged: false }).eq("id", input.submission_id).select("id").single());
  }
  return json({ ok: true, push, rescore });
});
