/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
// Questions for the early-entry game. Each answer is a year, and none of these years is used by a station code,
// a station text or the booklet, so a student cannot find it in the app. The year is never sent to the phone.
export const EARLY_GAME_QUESTIONS: { year: string; text: string }[] = [
  { year: "1918", text: "באיזו שנה הונחה אבן הפינה לאוניברסיטה העברית בירושלים בהר הצופים?" },
  { year: "1952", text: "באיזו שנה? נחתם הסכם עם גרמניה על תשלום שילומים, והפגנות סוערות מחוץ לכנסת." },
  { year: "1960", text: "באיזו שנה? ישראל הודיעה שאדולף אייכמן נתפס בארגנטינה ויובא לדין בירושלים." },
  { year: "1964", text: "באיזו שנה? הושלמה הובלת המים מהכנרת עד הנגב." },
  { year: "1984", text: "באיזו שנה? מבצע משה הטיס יהודים מאתיופיה דרך סודאן." }
];
