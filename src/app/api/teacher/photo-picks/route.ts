/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Admin-only photo picker for the grade book.
// GET ?station=1..10  -> every photo of that station (signed links) with its current pick
// GET ?summary=1      -> picks per station, for the tab badges
// POST {photo_id, pick: "use" | "hero" | "no" | null} -> save or clear one pick
import { allRows, api, db, HttpError, json, rate, requireAdmin, teacher } from "@/lib/server";
import { signMedia } from "@/lib/storage-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PICKS = ["use", "hero", "no"] as const;
type Pick = (typeof PICKS)[number];
const PHOTO_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::s(\d{1,2}))?$/;

export const GET = api(async req => {
  requireAdmin(await teacher());
  const params = new URL(req.url).searchParams;
  const client = db();
  if (params.get("summary")) {
    const rows = await allRows((from, to) => client.from("book_photo_picks").select("station_number,pick").range(from, to));
    const stations: Record<string, { use: number; hero: number; no: number }> = {};
    for (const r of rows) {
      const entry = (stations[String(r.station_number)] ??= { use: 0, hero: 0, no: 0 });
      entry[r.pick] += 1;
    }
    return json({ stations });
  }
  const station = Number(params.get("station"));
  if (!Number.isInteger(station) || station < 1 || station > 10) throw new HttpError(400, "תחנה לא מוכרת.");
  const [subs, students, picks] = await Promise.all([
    allRows((from, to) => client.from("submissions")
      .select("id,student_id,photo_web_url,photo_print_url,photo_caption,side_quest_media_url,side_media_urls,teacher_flagged,flag_reason_he")
      .eq("station_number", station).eq("ai_gatekeeper_passed", true).eq("teacher_flagged", false).order("id").range(from, to)),
    allRows((from, to) => client.from("students").select("id,full_name,kita").order("id").range(from, to)),
    allRows((from, to) => client.from("book_photo_picks").select("photo_id,pick").eq("station_number", station).order("photo_id").range(from, to))
  ]);
  const who = new Map(students.map(s => [s.id, s]));
  const pickOf = new Map(picks.map(p => [p.photo_id, p.pick]));
  type Raw = { id: string; student: string; kita: string; caption: string; side: boolean; thumb: string; full: string };
  const raw: Raw[] = [];
  for (const s of subs) {
    if (s.flag_reason_he) continue;
    const student = who.get(s.student_id);
    if (!student) continue;
    const base = { student: student.full_name, kita: student.kita };
    const main = s.photo_web_url || s.photo_print_url;
    if (main) raw.push({ ...base, id: s.id, caption: s.photo_caption ?? "", side: false, thumb: s.photo_web_url || s.photo_print_url!, full: s.photo_print_url || s.photo_web_url! });
    const extra = [...new Set([s.side_quest_media_url, ...(s.side_media_urls ?? [])].filter((u): u is string => !!u))];
    extra.forEach((url, i) => raw.push({ ...base, id: `${s.id}:s${i + 1}`, caption: "", side: true, thumb: url, full: url }));
  }
  raw.sort((a, b) => a.kita.localeCompare(b.kita, "he") || a.student.localeCompare(b.student, "he") || a.id.localeCompare(b.id));
  const items = await Promise.all(raw.map(async r => ({ ...r, thumb: await signMedia(r.thumb), full: await signMedia(r.full), pick: pickOf.get(r.id) ?? null })));
  return json({ station, items });
});

export const POST = api(async req => {
  requireAdmin(await teacher());
  await rate("photo-picks", 3000, 3600);
  const body = (await req.json().catch(() => null)) as { photo_id?: unknown; pick?: unknown } | null;
  const match = typeof body?.photo_id === "string" ? PHOTO_ID.exec(body.photo_id) : null;
  if (!match) throw new HttpError(400, "תמונה לא מוכרת.");
  const pick = body?.pick;
  if (pick !== null && !(typeof pick === "string" && (PICKS as readonly string[]).includes(pick))) throw new HttpError(400, "בחירה לא מוכרת.");
  const client = db();
  const photo_id = body!.photo_id as string;
  if (pick === null) {
    const { error } = await client.from("book_photo_picks").delete().eq("photo_id", photo_id);
    if (error) throw new HttpError(500, "השמירה נכשלה.");
    return json({ ok: true });
  }
  const { data: sub, error: lookup } = await client.from("submissions").select("id,station_number").eq("id", match[1]).maybeSingle();
  if (lookup) throw new HttpError(500, "השמירה נכשלה.");
  if (!sub) throw new HttpError(404, "ההגשה לא נמצאה.");
  const { error } = await client.from("book_photo_picks").upsert(
    { photo_id, submission_id: sub.id, station_number: sub.station_number, pick: pick as Pick, updated_at: new Date().toISOString() },
    { onConflict: "photo_id" });
  if (error) throw new HttpError(500, "השמירה נכשלה.");
  return json({ ok: true });
});
