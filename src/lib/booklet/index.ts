/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { createHash } from "node:crypto";
import { db, checked, HttpError } from "../server";
import { generate, lastProviderStatus } from "../ai";
import { STATIONS } from "../stations";
import { bannedHits, CHAPTERS, CLOSING_TITLES, usableAnswer, type BookletData, type BookletSection } from "./content";
import { chapterPrompt, chapterSchema, inputWords, plainChapter, PROMPT_VERSION, validateChapter, type ChapterInput } from "./narrative";
import { choosePhoto, type PhotoDecision } from "./photos";
import { buildPptx } from "./pptx";

type Narrative = Record<string, { body: string[]; thread: string; fallback?: boolean }>;
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i]);
  }));
  return out;
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function writeChapter(c: ChapterInput): Promise<{ body: string[]; thread: string; fallback?: boolean; problems?: string[] }> {
  if (inputWords(c) < 14) { const p = plainChapter(c); if (p) return { ...p, fallback: true }; throw new HttpError(422, "אין חומר לפרק."); }
  let problems: string[] = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const extra = attempt && problems.length ? `תיקון נדרש מהניסיון הקודם: ${problems.join("; ")}. היצמד לחומר ולמילים של התלמיד, קצר ופשוט.` : "";
      const r = await generate(chapterPrompt(c, extra), chapterSchema);
      problems = validateChapter(r, c);
      if (!problems.length) return r;
    } catch (e) {
      if (e instanceof HttpError && e.status === 429) await sleep(4000 * (attempt + 1));
      else if (e instanceof HttpError && e.status === 503) throw new HttpError(503, `${e.message} (שירות ה־AI החזיר קוד ${lastProviderStatus ?? "לא ידוע"})`);
      else problems = [e instanceof Error ? e.message.slice(0, 80) : "error"];
    }
  }
  // Could not get a grounded chapter from the model: print the student's own words instead of anything invented.
  const p = plainChapter(c);
  if (!p) throw new HttpError(502, "לא הצלחנו להפיק פרק. נסה שוב.");
  return { ...p, fallback: true, problems };
}

export type BookletResult = { file: Buffer; filename: string; cached: boolean; manifest: unknown };

export async function buildBooklet(studentId: string, regenerate = false): Promise<BookletResult> {
  const client = db();
  const student = checked(await client.from("students").select("*").eq("id", studentId).maybeSingle(), true);
  if (!student) throw new HttpError(404, "התלמיד לא נמצא.");
  const [subs, summary, cacheRow] = await Promise.all([
    client.from("submissions").select("*").eq("student_id", studentId).eq("ai_gatekeeper_passed", true).eq("teacher_flagged", false).order("station_number").then(r => checked(r, true) ?? []),
    client.from("final_summaries").select("*").eq("student_id", studentId).maybeSingle().then(r => checked(r, true)),
    client.from("student_booklets").select("*").eq("student_id", studentId).maybeSingle().then(r => r.error ? null : r.data)
  ]);

  // Chapters exist only for stations the student actually completed; a chapter is never made up.
  const titles = new Map(CHAPTERS ? Object.entries(CHAPTERS).map(([k, v]) => [Number(k), v.title] as const) : []);
  const present = subs.filter(s => !s.flag_reason_he && s.station_number >= 1 && s.station_number <= 10);
  const inputs: ChapterInput[] = [];
  for (const s of present) {
    const station = STATIONS.find(x => x.station_number === s.station_number)!;
    const qa = station.prompt_questions.map(q => ({ question: q.label, answer: usableAnswer((s.answers as Record<string, string> | null)?.[q.id]) })).filter(q => q.answer);
    const takeaway = usableAnswer(s.takeaway_text);
    const c: ChapterInput = { station: s.station_number, qa, source: usableAnswer(s.source_citation_text), ownWords: usableAnswer(s.source_own_words_text), takeaway, caption: usableAnswer(s.photo_caption), nextTitle: null };
    if (takeaway && (qa.length || c.ownWords)) inputs.push(c);
  }
  if (!inputs.length) throw new HttpError(422, "אין עדיין תכנים שהושלמו לחוברת של התלמיד.");
  inputs.forEach((c, i) => { c.nextTitle = inputs[i + 1] ? titles.get(inputs[i + 1].station) ?? null : null; });
  const finalText = (k: "q1_top_station" | "q2_two_ideas" | "q3_society_challenge" | "q4_my_role" | "q5_before_after" | "q6_three_pillars_essay") => usableAnswer(summary?.[k]);
  inputs[0].startingSelf = inputs[0].qa[0]?.answer ?? inputs[0].takeaway;
  if (finalText("q5_before_after")) inputs[inputs.length - 1].before_after = finalText("q5_before_after");

  const hash = createHash("sha256").update(JSON.stringify({ v: PROMPT_VERSION, inputs })).digest("hex");
  let narrative: Narrative;
  const cached = !regenerate && cacheRow?.inputs_hash === hash;
  if (cached) narrative = cacheRow!.narrative;
  else {
    narrative = {};
    const written = await pool(inputs, 3, async c => ({ c, r: await writeChapter(c) }));
    for (const { c, r } of written) narrative[String(c.station)] = { body: r.body, thread: r.thread, ...(r.fallback ? { fallback: true } : {}) };
  }

  // Photos: student photo first, then stock, otherwise no panel.
  const used = new Set<string>(), stockUsed = { n: 0 };
  const decisions: PhotoDecision[] = [];
  const sections: BookletSection[] = [];
  for (const c of inputs) {
    const sub = present.find(s => s.station_number === c.station)!;
    const { visual, decision } = await choosePhoto({ station: c.station, url: sub.photo_print_url || sub.photo_web_url, caption: c.caption }, used, stockUsed);
    decisions.push(decision);
    const n = narrative[String(c.station)];
    sections.push({ station: c.station, ...CHAPTERS[c.station], body: n.body, takeaway: c.takeaway, thread: n.thread, visual });
  }

  const closingItems = [finalText("q1_top_station"), finalText("q2_two_ideas"), finalText("q3_society_challenge"), finalText("q4_my_role"), finalText("q5_before_after"), finalText("q6_three_pillars_essay")];
  const closing = closingItems.some(Boolean) ? closingItems.map((text, i) => text ? { title: CLOSING_TITLES[i], text } : null) : null;
  const role = finalText("q4_my_role");
  const lastLine = (role ? role.split(/(?<=[.!?])\s/)[0] : sections[sections.length - 1].takeaway).slice(0, 160);
  const credits = [...new Set(decisions.filter(d => d.credit).map(d => d.credit!))];
  const now = new Date();
  const data: BookletData = { name: student.full_name, kita: student.kita, dateLabel: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`, sections, closing, lastLine, credits };

  // Last check on everything that will be printed.
  const printed = [data.name, data.kita, data.lastLine, ...data.credits, ...sections.flatMap(x => [x.title, x.concept, x.takeaway, x.thread, x.visual?.caption ?? "", ...x.body]), ...(closing ?? []).map(c => c?.text ?? "")].join("\n");
  if (bannedHits(printed).length) throw new HttpError(422, "בחוברת זוהה ניסוח שאסור להדפסה. אפשר ליצור מחדש.");
  const { pptx, fit } = await buildPptx(data);

  const manifest = { generated_at: now.toISOString(), prompt_version: PROMPT_VERSION, chapters: sections.map(s => s.station), photos: decisions,
    fallback_chapters: Object.entries(narrative).filter(([, v]) => v.fallback).map(([k]) => Number(k)), closing: !!closing, text_fit: fit };
  if (!cached) {
    const saved = await client.from("student_booklets").upsert({ student_id: studentId, inputs_hash: hash, narrative, manifest, updated_at: now.toISOString() });
    if (saved.error) console.error("booklet cache not saved");
  }
  console.info("booklet manifest", JSON.stringify({ student: studentId, ...manifest }));
  return { file: pptx, filename: `bishvil-yisrael-${student.full_name}-${student.kita}.pptx`, cached, manifest };
}
