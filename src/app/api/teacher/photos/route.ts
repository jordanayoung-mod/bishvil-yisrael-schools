/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Staff-only download: every student photo of one class as a ZIP, organised by student.
// ?kita=י׳1 (admins choose the class; a class teacher always gets their own)
// &kind=print (default) | web | both      &station=1..10 | practice (optional, to split a big class)
import { allRows, api, classOf, db, HttpError, rate, teacher } from "@/lib/server";
import { readMedia } from "@/lib/storage-server";
import { KITOT, type Kita } from "@/lib/types";
import { ZipWriter } from "@/lib/zip";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "") || "student";
const ext = (key: string) => (key.match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "bin").toLowerCase();
const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;

type Job = { folder: string; file: string; url: string; student: string; station: string; caption: string };

export const GET = api(async req => {
  const access = await teacher();
  const params = new URL(req.url).searchParams;
  const own = classOf(access);
  const kita = (own ?? params.get("kita")) as Kita | null;
  if (!kita || !KITOT.includes(kita)) throw new HttpError(400, "יש לבחור כיתה.");
  const kind = params.get("kind") ?? "print";
  if (!["print", "web", "both"].includes(kind)) throw new HttpError(400, "סוג קובץ לא מוכר.");
  const only = params.get("station");
  if (only && only !== "practice" && !/^(10|[1-9])$/.test(only)) throw new HttpError(400, "תחנה לא מוכרת.");
  await rate(`photos-zip:${kita}`, 20, 3600);

  const client = db();
  const students = await allRows((from, to) => client.from("students").select("id,full_name,kita").eq("kita", kita).order("full_name").range(from, to));
  const ids = students.map(s => s.id);
  const [subs, practice] = ids.length ? await Promise.all([
    allRows((from, to) => client.from("submissions").select("student_id,station_number,photo_web_url,photo_print_url,photo_caption,side_quest_media_url,side_media_urls").in("student_id", ids).order("student_id").order("station_number").range(from, to)),
    allRows((from, to) => client.from("practice_submissions").select("student_id,photo_web_url,photo_print_url,photo_caption").in("student_id", ids).order("student_id").range(from, to))
  ]) : [[], []];

  // One folder per student; two students with the same name get a short id so nothing is overwritten.
  const seen = new Map<string, number>();
  for (const s of students) seen.set(clean(s.full_name), (seen.get(clean(s.full_name)) ?? 0) + 1);
  const folderOf = new Map(students.map(s => [s.id, seen.get(clean(s.full_name))! > 1 ? `${clean(s.full_name)} (${s.id.slice(0, 4)})` : clean(s.full_name)]));
  const nameOf = new Map(students.map(s => [s.id, s.full_name]));

  const jobs: Job[] = [];
  const used = new Set<string>();
  const push = (j: Job) => { if (j.url && !used.has(j.folder + j.url)) { used.add(j.folder + j.url); jobs.push(j); } };
  for (const s of subs) {
    const n = String(s.station_number).padStart(2, "0"), folder = folderOf.get(s.student_id)!, who = nameOf.get(s.student_id)!, caption = s.photo_caption ?? "";
    if (only && only !== String(s.station_number)) continue;
    if (kind !== "web" && s.photo_print_url) push({ folder, file: `station-${n}-print.${ext(s.photo_print_url)}`, url: s.photo_print_url, student: who, station: String(s.station_number), caption });
    if (kind !== "print" && s.photo_web_url) push({ folder, file: `station-${n}-web.${ext(s.photo_web_url)}`, url: s.photo_web_url, student: who, station: String(s.station_number), caption });
    const side = [s.side_quest_media_url, ...((s.side_media_urls as string[] | null) ?? [])].filter((u): u is string => !!u);
    [...new Set(side)].forEach((u, i) => push({ folder, file: `station-${n}-side-${i + 1}.${ext(u)}`, url: u, student: who, station: String(s.station_number), caption: "" }));
  }
  for (const p of practice) {
    if (only && only !== "practice") continue;
    const folder = folderOf.get(p.student_id)!, who = nameOf.get(p.student_id)!, caption = p.photo_caption ?? "";
    if (kind !== "web" && p.photo_print_url) push({ folder, file: `practice-print.${ext(p.photo_print_url)}`, url: p.photo_print_url, student: who, station: "practice", caption });
    if (kind !== "print" && p.photo_web_url) push({ folder, file: `practice-web.${ext(p.photo_web_url)}`, url: p.photo_web_url, student: who, station: "practice", caption });
  }
  if (!jobs.length) throw new HttpError(404, "אין עדיין תמונות להורדה בבחירה הזאת.");

  const zip = new ZipWriter(), enc = new TextEncoder(), root = clean(kita);
  const rows: string[] = [["student", "station", "file", "caption"].map(csv).join(",")];
  const missing: string[] = [];
  let i = 0, done = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (done) return controller.close();
        if (i < jobs.length) {
          const job = jobs[i++];
          const media = await readMedia(job.url);
          if (!media) { missing.push(`${job.folder}/${job.file}`); return; }
          rows.push([job.student, job.station, `${job.folder}/${job.file}`, job.caption].map(csv).join(","));
          controller.enqueue(zip.add(`${root}/${job.folder}/${job.file}`, media.bytes));
          return;
        }
        controller.enqueue(zip.add(`${root}/captions.csv`, enc.encode("\uFEFF" + rows.join("\r\n"))));
        if (missing.length) controller.enqueue(zip.add(`${root}/missing-files.txt`, enc.encode(missing.join("\n"))));
        controller.enqueue(zip.finish());
        done = true;
      } catch (e) { controller.error(e); }
    }
  });
  const label = `class-${KITOT.indexOf(kita) + 1}-${only ? `station-${only}-` : ""}${kind}`;
  return new Response(stream, { headers: {
    "Content-Type": "application/zip", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="bishvil-photos-${label}.zip"`
  } });
});
