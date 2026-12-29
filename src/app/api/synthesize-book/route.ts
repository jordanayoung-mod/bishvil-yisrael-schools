/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { allRows, api, db, HttpError, json, rate, requireAdmin, teacher } from "@/lib/server";
import { generate } from "@/lib/ai";
import { signMedia } from "@/lib/storage-server";
import { selectBookQuotes, type Book } from "@/lib/book";
import { STATIONS } from "@/lib/stations";
import type { Student, Submission, Summary } from "@/lib/types";
export const maxDuration = 60;
export const POST = api(async () => {
  requireAdmin(await teacher());
  await rate("synthesize-book", 4);
  const [roster, work, finals] = await Promise.all([
    allRows((from,to) => db().from("students").select("*").order("id").range(from,to)),
    allRows((from,to) => db().from("submissions").select("*").eq("ai_gatekeeper_passed", true).eq("teacher_flagged", false).is("flag_reason_he", null).order("id").range(from,to)),
    allRows((from,to) => db().from("final_summaries").select("*").order("id").range(from,to))
  ]);
  const students: Student[] = roster, submissions: Submission[] = work, summaries: Summary[] = finals;
  if (!students.length || !submissions.length) throw new HttpError(422, "אין עדיין מספיק תכנים ליצירת ספר.");
  const selection = selectBookQuotes(students, submissions);
  if (selection.unavailable.length)
    throw new HttpError(422, `כדי שכל תלמיד יופיע, חסרה תובנה מאושרת עבור: ${selection.unavailable.join("، ")}. לא ייכלל תוכן שסומן כרגיש.`);
  const missingStops = STATIONS.filter(s => (selection.buckets.get(s.station_number)?.length ?? 0) < 6 ||
    submissions.filter(u => u.station_number === s.station_number && u.photo_print_url).length < 6);
  if (missingStops.length)
    throw new HttpError(422, `דרושים לפחות שישה ציטוטים ושש תמונות לכל תחנה. חסר בתחנות: ${missingStops.map(s => s.station_number).join(", ")}.`);
  const pages = 42 + Math.ceil(selection.extra.length / 8) + Math.max(1, Math.ceil(students.length / 12));
  if (pages > 60) throw new HttpError(422, "התוכן חורג מ־60 עמודים. יש לפצל את השכבה לקבוצות בעריכה לפני הפקה.");
  // Names and media URLs never leave the server for cohort synthesis.
  const response = await generate(`כתוב סיכום שכבה לכל אחת מעשר תחנות המסע. התבסס רק על DATA, בלי להוסיף אירועים, מספרים, ציטוטים או פרטים שלא נמסרו.
בלי שמות, בלי מידע אישי ובלי ייחוס אמונות לתלמידים. כל סיכום 120–180 מילים, בעברית ערוכה ובפסקאות.
החזר {"sections":[{"station_number":1,"text":"..."}]} עם עשר תחנות בדיוק.
DATA: ${JSON.stringify(STATIONS.map(s => ({
    station_number: s.station_number, title: s.title_he,
    insights: submissions.filter(u => u.station_number === s.station_number).map(u => u.takeaway_text.slice(0, 500)).slice(0, 100)
  })))}`, z.object({ sections: z.array(z.object({
    station_number: z.number().int().min(1).max(10), text: z.string().min(100).max(6000)
  })).length(10) }));
  if (new Set(response.sections.map(s => s.station_number)).size !== 10) throw new HttpError(502, "הסיכום לא כלל את כל התחנות. נסה שוב.");
  const book: Book = {
    generated_at: new Date().toISOString(), student_count: students.length, pass_count: submissions.length,
    sections: await Promise.all(STATIONS.map(async station => ({
      station, synthesis: response.sections.find(s => s.station_number === station.station_number)!.text,
      quotes: selection.buckets.get(station.station_number)!,
      photos: await Promise.all(submissions.filter(u => u.station_number === station.station_number && u.photo_print_url)
        .sort((a,b) => Number(b.is_stop_mvp) - Number(a.is_stop_mvp)).slice(0, 6).map(async u => ({
          url: await signMedia(u.photo_print_url), caption: u.photo_caption.slice(0, 200),
          name: students.find(s => s.id === u.student_id)!.full_name
        })))
    }))),
    extra_quotes: selection.extra,
    closing: students.map(s => ({ name: s.full_name, text: summaries.find(f => f.student_id === s.id)?.q4_my_role ?? "" }))
  };
  if (book.closing.some(c => !c.text)) throw new HttpError(422, "לפסיפס הסיום חסרים משפטי הסיום של חלק מהתלמידים. השלימו את סיכומי המסע.");
  return json({ book });
});
