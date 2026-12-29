/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Draft, Missing, Station } from "./types";

export function shabbatActive(manual = false, now = new Date()): boolean {
  if (manual) return true;
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  }).format(now);
  return local >= "2026-12-18 16:00" && local < "2026-12-19 18:00";
}

export function checkReadiness(draft: Draft, station: Station): Missing[] {
  const missing: Missing[] = [];
  const require = (field: string, value: string | undefined, message: string) => {
    if (!value?.trim()) missing.push({ field, message });
  };
  if (station.station_number === 0) {
    // Practice station: only the name (typed or dictated) and a photo are needed.
    for (const q of station.prompt_questions) require(q.id, draft.answers[q.id], "כתוב או הקלט את השם שלך.");
    if (!draft.photo && !(draft.photo_web_url && draft.photo_print_url))
      missing.push({ field: "photo", message: "חסרה תמונה. צלם כל דבר, זו רק בדיקה." });
    return missing;
  }
  if (!station.no_source) {
    require("source_citation_text", draft.source_citation_text, "בחר ציטוט מהחוברת וציין עמוד.");
    require("source_own_words_text", draft.source_own_words_text, "מה המקור אומר בשפה שלך?");
  }
  for (const q of station.prompt_questions) require(q.id, draft.answers[q.id], `עוד רגע על השאלה: ${q.label}`);
  require("takeaway_text", draft.takeaway_text, "איזו תובנה אתה לוקח מכאן?");
  require("photo_caption", draft.photo_caption, "תן לתמונה כיתוב שמחבר אותה לתחנה.");
  if (!draft.photo && !(draft.photo_web_url && draft.photo_print_url))
    missing.push({ field: "photo", message: "חסרה תמונה מכבדת מהשטח." });
  // Extra photos are optional, but a photo that is added needs its short explanation.
  (station.extra_photos_he ?? []).forEach((_, i) => {
    if (draft.extra_media?.[i]) require(`extra_note_${i}`, draft.answers[`extra_note_${i}`], "הסבר למה בחרת בתמונה הזאת.");
  });
  if (draft.side_quest_completed && station.side_quest && !draft.side_media?.length)
    missing.push({ field: "side_media", message: "צרף תיעוד למשימת הבונוס או בטל את הבחירה." });
  if (draft.side_quest_completed && station.side_quest?.media === "pair" && draft.side_media?.length !== 2)
    missing.push({ field: "side_media", message: "למשימה הזאת צריך שתי תמונות: לפני ואחרי." });
  return missing;
}

// The photos of one submission are stored in one list: the bonus-task media first, then whatever optional extra photos
// the student added (none, one or more, in the order they were added).
export function splitSubmissionMedia(station: Station, submission: { side_quest_completed?: boolean; side_media_urls?: string[] }) {
  const urls = submission.side_media_urls ?? [];
  const sideCount = submission.side_quest_completed && station.side_quest ? (station.side_quest.media === "pair" ? 2 : 1) : 0;
  return { side: urls.slice(0, sideCount), extras: urls.slice(sideCount) };
}

// Is a station open for this student? A station the student has already submitted closes for them,
// and opens again only if they enter its code after that submission. Otherwise the usual rule holds:
// open for everyone once staff open it, or for this student alone once they enter the code.
export function stationOpenForStudent(input: { globalLocked: boolean; ownUnlockAt: string | null; submittedAt: string | null }): boolean {
  const own = input.ownUnlockAt ? Date.parse(input.ownUnlockAt) : null;
  if (input.submittedAt) return own !== null && own > Date.parse(input.submittedAt);
  return !input.globalLocked || own !== null;
}

export function firstWave(unlockedAt: string | null, now = Date.now()): boolean {
  if (!unlockedAt) return false;
  const elapsed = now - new Date(unlockedAt).getTime();
  return elapsed >= 0 && elapsed <= 20 * 60 * 1000;
}

// Golden Hour: a teacher-started window in which every submission earns double base points.
export const GOLDEN_BONUS = 100;
// "270" becomes "4 שעות ו־30 דקות" so a long Golden Hour is easy to read.
export function minutesHe(total: number): string {
  const m = Math.max(0, Math.round(total));
  if (m < 60) return `${m} דקות`;
  const h = Math.floor(m / 60), rest = m % 60;
  const hours = h === 1 ? "שעה" : `${h} שעות`;
  return rest ? `${hours} ו־${rest} דקות` : hours;
}
export function goldenActive(until: string | null | undefined, now = Date.now()): boolean {
  return Boolean(until) && new Date(until as string).getTime() > now;
}

// Mystery bonus: a small random surprise on some submissions, capped per student so it stays fair.
export const MYSTERY_BONUS = 25, MYSTERY_CHANCE_PERCENT = 15, MYSTERY_MAX_PER_STUDENT = 3;

// Code cracker: the first class to open a locked station with its code earns this for every student in the class.
export const CODE_CRACK_BONUS = 50;
// Early-entry game: seconds to read the message, seconds to answer, and the points taken off for a miss.
export const EARLY_GAME = { readSeconds: 10, answerSeconds: 10, penalty: 200 } as const;

// Teacher-chosen MVP award reasons. The first one is used when no reason is picked.
export const MVP_CATEGORIES = ["התשובה הבולטת", "התשובה הכי אמיצה", "השאלה הכי טובה", "הכיתוב הכי מצחיק", "התובנה העמוקה ביותר"] as const;

// Standings use each class's average XP per student, so a class's size does not decide the race.
export const classAverage = (c: { xp: number; total: number }) => c.total ? c.xp / c.total : 0;
export function classRanking(classes: { kita: string; xp: number; total: number }[]): string[] {
  return [...classes].sort((a, b) => classAverage(b) - classAverage(a) || b.xp - a.xp || a.kita.localeCompare(b.kita, "he")).map(c => c.kita);
}
// Returns a message when the order of the classes changed in a way the student would care about.
export function overtakeMessage(previous: string[] | null, current: string[], myKita: string | undefined, anyPoints: boolean): string | null {
  if (!previous || !anyPoints || previous.length !== current.length) return null;
  if (previous[0] !== current[0]) return `🏁 ${current[0]} תפסה את המקום הראשון!`;
  if (!myKita) return null;
  const before = previous.indexOf(myKita), after = current.indexOf(myKita);
  if (after < before) return `📈 הכיתה שלך עקפה את ${previous[after]} ועלתה למקום ${after + 1}!`;
  if (after > before) return `⚠️ ${current[after - 1]} עקפה את הכיתה שלך. הולכים להחזיר?`;
  return null;
}

export function emptyDraft(station_number: number): Draft {
  return { station_number, source_citation_text: "", source_own_words_text: "", answers: {},
    takeaway_text: "", photo_caption: "", side_quest_completed: false, queued: false, revision: 0 };
}
