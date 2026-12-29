/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { STATIONS } from "./stations";

export const EVENT_DAYS = Array.from({ length: 11 }, (_, i) => `2026-12-${String(13 + i).padStart(2, "0")}`);
export type Audience = "admin" | "teacher";
export type Stats = { missing: Record<number, number>; submitted: Record<number, number>; mvpAwarded: Record<number, number>; alerts: number; scope: string };

// The calendar day in Israel, as YYYY-MM-DD.
export function israelDay(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
// Which day of the trip to show: today if it is a trip day, otherwise the nearest end.
export function planDay(now = new Date()): string {
  const today = israelDay(now);
  if (EVENT_DAYS.includes(today)) return today;
  return today < EVENT_DAYS[0] ? EVENT_DAYS[0] : EVENT_DAYS[EVENT_DAYS.length - 1];
}
export function dayLabel(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat("he-IL", { timeZone: "UTC", weekday: "long" }).format(date);
  return `${weekday} · ${Number(day.slice(8))}.12`;
}
// A station belongs to the day written in its date label, for example "14.12 | 08:00" or "מוצ״ש 19.12".
export function stationDay(station: { date_label_he: string }): string | null {
  const match = station.date_label_he.match(/(\d{1,2})\.12/);
  return match ? `2026-12-${match[1].padStart(2, "0")}` : null;
}
const stationsOn = (day: string) => STATIONS.filter(s => stationDay(s) === day);

// The built-in plan. Admins can replace any day's list in the dashboard if the schedule changes.
export function defaultPlan(day: string, audience: Audience): string[] {
  const today = stationsOn(day), first = EVENT_DAYS[0], second = EVENT_DAYS[1];
  const items: string[] = [];
  if (audience === "admin") {
    for (const s of today) items.push(`פתחו את תחנה ${s.station_number} ״${s.title_he}״ (${s.date_label_he}) כשהקבוצה מגיעה: מרחב הצוות ← פתיחת תחנות.`);
    if (!today.length) items.push("אין תחנות מתוכננות היום. אפשר להשתמש ביום לעידוד: הודעה לכל השכבה או שעת זהב.");
    if (day === first) items.push("ודאו שכל התלמידים נרשמו מהסמל במסך הבית ושהם יודעים איך להגיש.", "בערב: ודאו שכל מחנך בחר MVP לתחנה 1.");
    if (day === second) items.push("אחרי תפילה: בקשו מהתלמידים לפתוח את האפליקציה. מסכי ה־MVP של תחנה 1 מחכים להם. הכריזו בפני כולם על המצטיינים בכל כיתה ועל הפרס, ואחרי זה על פרס הכיתה המנצחת.");
    if (today.length >= 3) items.push("יש היום כמה תחנות. שקלו להפעיל שעת זהב באחת מהן, בהפתעה.");
    if (day === "2026-12-18") items.push("תחנות 6 ו־7 ננעלות לפני שבת. הנעילה האוטומטית מתחילה ב־16:00 ונמשכת עד מוצאי שבת 18:00.");
    if (day === "2026-12-19") items.push("במוצאי שבת, אחרי 18:00, פתחו את תחנה 8.");
    if (day === EVENT_DAYS[EVENT_DAYS.length - 1]) items.push("התחנה האחרונה היום. הזכירו לתלמידים לכתוב את יומן הסיכום.", "אחרי המסע: בדקו את תור תשומת הלב והפיקו את ספר השכבה.");
    items.push("שלחו הודעה לכל השכבה שפותחת את היום, ואם צריך עדכנו כיתה אחת בנפרד.");
  } else {
    for (const s of today) items.push(`תחנה ${s.station_number} ״${s.title_he}״ (${s.date_label_he}): ודאו שהתלמידים כותבים ומצלמים במקום, ולא אחר כך.`);
    if (!today.length) items.push("אין תחנות מתוכננות היום. זה זמן טוב להזכיר לכיתה להשלים מה שחסר.");
    if (day === first) items.push("ודאו שכל תלמיד בכיתה נרשם מהסמל במסך הבית.");
    if (day === second) items.push("אחרי תפילה: בקשו מהתלמידים לפתוח את האפליקציה ולראות את מסך ה־MVP.");
    if (today.length) items.push("בערב: בחרו MVP לכיתה לתחנות של היום (מרחב הצוות ← בחירת MVP). אפשר לבחור גם לפי שיקול דעתכם, לא רק לפי הציון.");
    items.push("שלחו לכיתה הודעה מעודדת, למשל ״עוד כמה הגשות ואנחנו סוגרים את התחנה כולנו, כולל בונוס כיתתי!״");
  }
  return items;
}

// Automatic checks from the live data, shown next to the plan. They are not editable because they follow the data.
export function liveChecks(day: string, stats: Stats): string[] {
  const out: string[] = [];
  for (const s of STATIONS) {
    const d = stationDay(s);
    if (!d || d >= day) continue;
    const missing = stats.missing[s.station_number] ?? 0;
    if (missing > 0 && stats.submitted[s.station_number] !== undefined) out.push(`${missing} תלמידים ${stats.scope} טרם הגישו את תחנה ${s.station_number}. כדאי לעודד אותם בהודעה.`);
    if ((stats.submitted[s.station_number] ?? 0) > 0 && !(stats.mvpAwarded[s.station_number] ?? 0)) out.push(`טרם נבחר MVP לתחנה ${s.station_number} (${stats.submitted[s.station_number]} הגשות).`);
  }
  if (stats.alerts > 0) out.push(`יש ${stats.alerts} פניות לתשומת לב שמחכות לבדיקה.`);
  return out;
}
