/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
export const KITOT = ["י׳1", "י׳2", "י׳3", "י׳4"] as const;
export type Kita = typeof KITOT[number];
export type Pillar = "עם ישראל" | "ארץ ישראל" | "תורת ישראל";
export type Question = { id: string; label: string };
export type Station = {
  station_number: number;
  title_he: string;
  subtitle_he: string;
  date_label_he: string;
  shvil_name: string;
  booklet_pages: string;
  source_excerpt_he: string;
  prompt_questions: Question[];
  photo_instruction_he: string;
  etiquette_warning_he: string;
  pillars: Pillar[];
  side_quest: { title: string; instruction: string; xp: number; title_reward?: string; media: "photo" | "pair" | "audio" } | null;
  // Field stations without booklet reading: no "choose a sentence" or "in your own words" fields.
  no_source?: boolean;
  // Optional photos a student may add in addition to the one required main photo (one line per slot).
  extra_photos_he?: string[];
};
export type Student = {
  id: string; full_name: string; kita: Kita; xp_points: number;
  mvp_count: number; streak_count: number; titles: string[];
};
export type Settings = { shabbat_mode_active: boolean; active_station_number: number; broadcast_message_he: string | null; golden_until?: string | null; race_teaser_at?: string | null };
export type StationState = { station_number: number; is_locked: boolean; unlocked_at: string | null; clue?: string | null; code_open?: boolean };
export type Submission = {
  id: string; student_id: string; station_number: number;
  source_citation_text: string; source_own_words_text: string;
  answers: Record<string, string>; takeaway_text: string;
  photo_web_url: string; photo_print_url: string; photo_caption: string;
  ai_gatekeeper_passed: boolean; ai_headline_he: string | null; ai_praise_he: string | null;
  ai_missing_prompts: Missing[]; xp_earned: number; status: string;
  is_first_wave: boolean; is_stop_mvp: boolean; trivia_solved: boolean;
  teacher_flagged: boolean; flag_reason_he: string | null; best_quote_he: string | null;
  quality_score?: number | null;
  score_breakdown?: import("./rubric").Breakdown | null;
  mvp_category?: string | null; golden_bonus?: number; mystery_bonus?: number;
  side_quest_completed?: boolean; side_media_urls?: string[];
};
export type Missing = { field: string; message: string };
export type Draft = {
  station_number: number; source_citation_text: string; source_own_words_text: string;
  answers: Record<string, string>; takeaway_text: string; photo_caption: string;
  photo?: Blob; photo_web_url?: string; photo_print_url?: string;
  side_media?: Blob[]; extra_media?: (Blob | undefined)[];
  side_quest_completed: boolean; queued: boolean; revision: number;
};
export type Summary = {
  student_id: string; q1_top_station: string; q2_two_ideas: string; q3_society_challenge: string;
  q4_my_role: string; q5_before_after: string; q6_three_pillars_essay: string;
  ai_rubric_score?: Record<string, number> | null; ai_overall_feedback_he?: string | null;
  teacher_final_score?: number | null;
};
export const FINAL_QUESTIONS = [
  ["q1_top_station", "איזו תחנה נשארה איתך, ולמה דווקא היא?"],
  ["q2_two_ideas", "בחר שני רעיונות מהמקורות והסבר את הקשר ביניהם."],
  ["q3_society_challenge", "איזה אתגר בחברה הישראלית פגשת במסע?"],
  ["q4_my_role", "השלם: החלק שלי בבניית החברה הישראלית הוא..."],
  ["q5_before_after", "מה חשבת לפני המסע, ומה השתנה בדרך?"],
  ["q6_three_pillars_essay", "חבר בין עם ישראל, ארץ ישראל ותורת ישראל. שלב מקורות, רגע מהשטח וצעד אישי."]
] as const;
export const RUBRIC = { source: 25, depth: 25, photo: 15, personal: 25, organization: 10 } as const;
export const RUBRIC_HE: Record<keyof typeof RUBRIC, string> = {
  source: "שימוש במקורות", depth: "עומק", photo: "תיעוד חזותי", personal: "כתיבה אישית", organization: "ארגון"
};
