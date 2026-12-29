/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { randomInt } from "node:crypto";
import { after } from "next/server";
import { api, body, checked, db, ensureEditing, HttpError, identity, json, rate } from "@/lib/server";
import { canonicalMedia, ownedMedia, signStudentSubmission } from "@/lib/storage-server";
import { firstWave, goldenActive, GOLDEN_BONUS, MYSTERY_BONUS, MYSTERY_CHANCE_PERCENT, MYSTERY_MAX_PER_STUDENT } from "@/lib/rules";
import { PRACTICE_STATION, STATIONS } from "@/lib/stations";
import { scoreStation } from "@/lib/scoring";

const text = z.string().trim().min(1).max(6000);
const inputSchema = z.object({
  station_number: z.number().int().min(0).max(10),
  source_citation_text: text, source_own_words_text: text,
  answers: z.record(z.string(), text), takeaway_text: text, photo_caption: text,
  photo_web_url: z.string().url(), photo_print_url: z.string().url(),
  side_quest_completed: z.boolean(), side_media_urls: z.array(z.string().url()).max(2).default([]),
  extra_media_urls: z.array(z.string().url()).max(4).default([])
});
export const POST = api(async req => {
  const id = await identity(req);
  await rate(`mission:${id}`, 40);
  const parsed = await body(req, inputSchema);
  const input = {
    ...parsed, photo_web_url: canonicalMedia(parsed.photo_web_url), photo_print_url: canonicalMedia(parsed.photo_print_url),
    side_media_urls: parsed.side_media_urls.map(canonicalMedia),
    extra_media_urls: parsed.extra_media_urls.map(canonicalMedia)
  };
  if (input.station_number === 0) {
    // Practice station: saved in its own table, with no points, no unlock rules and no AI scoring.
    await ensureEditing();
    for (const q of PRACTICE_STATION.prompt_questions)
      if (!input.answers[q.id]?.trim()) throw new HttpError(422, `חסרה תשובה: ${q.label}`);
    await Promise.all([
      ownedMedia(input.photo_web_url, id, 0, "web"), ownedMedia(input.photo_print_url, id, 0, "print")
    ]);
    const { station_number, side_quest_completed, side_media_urls, extra_media_urls, ...practiceFields } = input;
    void station_number; void side_quest_completed; void side_media_urls; void extra_media_urls;
    const saved = checked(await db().from("practice_submissions").upsert({
      ...practiceFields, student_id: id, updated_at: new Date().toISOString()
    }, { onConflict: "student_id" }).select("*").single());
    return json({ submission: await signStudentSubmission({
      ...saved, station_number: 0, side_quest_completed: false, side_media_urls: [], ai_gatekeeper_passed: true,
      ai_headline_he: null, ai_praise_he: null, ai_missing_prompts: [], xp_earned: 0, status: "passed",
      is_first_wave: false, is_stop_mvp: false, trivia_solved: false, teacher_flagged: false, flag_reason_he: null, best_quote_he: null
    }) });
  }
  const receivedAt = Date.now();
  const unlocked = await ensureEditing(id, input.station_number);
  const station = STATIONS[input.station_number - 1];
  for (const q of station.prompt_questions)
    if (!input.answers[q.id]?.trim()) throw new HttpError(422, `חסרה תשובה: ${q.label}`);
  // Extra photos are optional; each photo that was added needs its explanation (explanation k belongs to photo k).
  if (input.extra_media_urls.length > (station.extra_photos_he?.length ?? 0))
    throw new HttpError(422, "יותר מדי תמונות נוספות לתחנה הזאת. רענן את האפליקציה ונסה שוב.");
  for (let i = 0; i < input.extra_media_urls.length; i++)
    if (!input.answers[`extra_note_${i}`]?.trim()) throw new HttpError(422, "חסר הסבר לאחת התמונות הנוספות.");
  for (const key of Object.keys(input.answers))
    if (key.startsWith("extra_note_") && Number(key.slice(11)) >= input.extra_media_urls.length) delete input.answers[key];
  const existing = checked(await db().from("submissions").select("*").eq("student_id", id).eq("station_number", input.station_number).maybeSingle(), true);
  if (existing?.ai_gatekeeper_passed) return json({ submission: await signStudentSubmission(existing) });
  await Promise.all([
    ownedMedia(input.photo_web_url, id, input.station_number, "web"),
    ownedMedia(input.photo_print_url, id, input.station_number, "print"),
    ...input.side_media_urls.map(url => ownedMedia(url, id, input.station_number)),
    ...input.extra_media_urls.map(url => ownedMedia(url, id, input.station_number))
  ]);
  if (input.side_quest_completed && (!station.side_quest || input.side_media_urls.length !== (station.side_quest.media === "pair" ? 2 : 1)))
    throw new HttpError(422, "חסר תיעוד למשימת הבונוס.");
  const wave = firstWave(unlocked, receivedAt);
  const sideCompleted = input.side_quest_completed;
  const settings = checked(await db().from("app_settings").select("golden_until").eq("id", 1).single());
  const golden = goldenActive(settings.golden_until, receivedAt) ? GOLDEN_BONUS : 0;
  const earlier = checked(await db().from("submissions").select("mystery_bonus").eq("student_id", id), true) ?? [];
  const mystery = earlier.filter(s => (s.mystery_bonus ?? 0) > 0).length < MYSTERY_MAX_PER_STUDENT && randomInt(100) < MYSTERY_CHANCE_PERCENT ? MYSTERY_BONUS : 0;
  const xp = 100 + (wave ? 50 : 0) + (sideCompleted ? station.side_quest?.xp ?? 0 : 0) + golden + mystery;
  await ensureEditing(id, input.station_number);
  const { side_media_urls, extra_media_urls, ...fieldsToSave } = input;
  // One list, in a fixed order: bonus-task media, then the optional extra photos.
  const allMedia = [...side_media_urls, ...extra_media_urls];
  // A complete submission is always accepted. Scoring happens afterwards, in the background.
  const submission = checked(await db().from("submissions").upsert({
    ...fieldsToSave, student_id: id, side_quest_completed: sideCompleted,
    side_media_urls: allMedia, side_quest_media_url: sideCompleted ? side_media_urls[0] ?? null : null,
    ai_gatekeeper_passed: true, ai_headline_he: null, ai_praise_he: null, ai_missing_prompts: [],
    is_first_wave: wave, xp_earned: xp, golden_bonus: golden, mystery_bonus: mystery, status: "passed",
    updated_at: new Date().toISOString(), submitted_at: new Date().toISOString()
  }, { onConflict: "student_id,station_number" }).select("*").single());
  after(async () => {
    try {
      const result = await scoreStation(station, input);
      const score = { quote: result.quote, sensitive: result.sensitive, sensitivity_reason: result.sensitivity_reason };
      const quality = result.score, breakdown = result.breakdown;
      const exact = Boolean(score.quote) && (Object.values(input.answers).some(answer => answer.includes(score.quote)) || input.takeaway_text.includes(score.quote));
      const peers = checked(await db().from("submissions").select("quality_score").eq("station_number", input.station_number).eq("ai_gatekeeper_passed", true));
      const peerScores = peers.flatMap(p => p.quality_score === null ? [] : [p.quality_score]);
      const highlight = quality >= 90 && peerScores.length >= 5 &&
        peerScores.filter(value => value <= quality).length / peerScores.length >= 0.9;
      checked(await db().from("submissions").update({
        quality_score: quality, score_breakdown: breakdown, teacher_flagged: score.sensitive,
        flag_reason_he: score.sensitive ? score.sensitivity_reason : null,
        best_quote_he: exact ? score.quote : null, book_highlight: highlight
      }).eq("id", submission.id), true);
    } catch (error) {
      console.error("Background scoring skipped", error instanceof HttpError ? error.status : error instanceof Error ? error.name : "error");
    }
  });
  return json({ submission: await signStudentSubmission(submission) });
});
