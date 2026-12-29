/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Station, Student, Submission, Summary } from "./types";
export type BookQuote = { student_id: string; name: string; kita: string; text: string };
export type BookPhoto = { url: string; caption: string; name: string };
export type BookSection = { station: Station; synthesis: string; quotes: BookQuote[]; photos: BookPhoto[] };
export type Book = {
  generated_at: string; student_count: number; pass_count: number;
  sections: BookSection[]; extra_quotes: BookQuote[];
  closing: { name: string; text: string }[];
};
export function selectBookQuotes(students: Student[], submissions: Submission[]) {
  const represented = new Set<string>();
  const buckets = new Map<number, BookQuote[]>();
  for (let i = 1; i <= 10; i++) buckets.set(i, []);
  const eligible = submissions.filter(s => s.ai_gatekeeper_passed && !s.teacher_flagged && !s.flag_reason_he &&
    (s.best_quote_he?.trim() || s.takeaway_text.trim()));
  const quotesFor = (student: Student) => eligible.filter(s => s.student_id === student.id);
  const quote = (student: Student, entry: Submission): BookQuote => ({
    student_id: student.id, name: student.full_name, kita: student.kita,
    text: (entry.best_quote_he?.trim() || entry.takeaway_text.trim()).slice(0, 240)
  });
  const extra: BookQuote[] = [];
  const unavailable: string[] = [];
  // Place students with the fewest options first, rather than filling popular stops first.
  for (const student of [...students].sort((a, b) => quotesFor(a).length - quotesFor(b).length)) {
    const options = quotesFor(student);
    if (!options.length) { unavailable.push(student.full_name); continue; }
    const entry = options.sort((a, b) => buckets.get(a.station_number)!.length - buckets.get(b.station_number)!.length)
      .find(s => buckets.get(s.station_number)!.length < 6);
    if (entry) buckets.get(entry.station_number)!.push(quote(student, entry));
    else extra.push(quote(student, options[0]));
    represented.add(student.id);
  }
  for (let i = 1; i <= 10; i++) {
    const bucket = buckets.get(i)!;
    for (const entry of eligible.filter(s => s.station_number === i).sort((a,b) => Number(b.is_stop_mvp) - Number(a.is_stop_mvp))) {
      if (bucket.length >= 6) break;
      const student = students.find(s => s.id === entry.student_id);
      if (student && !bucket.some(q => q.student_id === student.id)) bucket.push(quote(student, entry));
    }
  }
  return { buckets, extra, unavailable, represented };
}
export type TeacherData = {
  students: Student[]; submissions: Submission[];
  stations: (Station & { is_locked: boolean; unlock_code?: string; unlocked_at: string | null; clue_released?: boolean })[];
  summaries: Summary[]; settings: { shabbat_mode_active: boolean; broadcast_message_he: string | null; golden_until?: string | null; race_teaser_at?: string | null };
  unlocks?: { student_id: string; station_number: number; unlocked_at: string }[]; subscribers?: number;
  classMessages?: { kita: string; message: string; updated_at: string }[];
  plans?: { day: string; admin_items: string[] | null; teacher_items: string[] | null }[];
  codeCracks?: { station_number: number; kita: string; bonus_xp: number }[];
  class_xp?: { kita: string; total: number; xp: number }[];
  early_games?: { student_id: string; released_at: string | null; resolved_at: string | null; passed: boolean | null; penalty_xp: number }[];
  practice?: { student_id: string; updated_at: string; answers?: Record<string, string>; photo_web_url?: string | null; photo_print_url?: string | null; photo_caption?: string | null }[];
  access?: { role: "admin" | "class"; kita: string | null };
};
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r\n]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
