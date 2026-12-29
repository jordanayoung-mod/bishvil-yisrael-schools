/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Settings, Station, Student, Submission, Summary } from "./types";
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type SubmissionRow = Submission & {
  side_quest_completed: boolean; side_quest_media_url: string | null; side_media_urls: string[];
  trivia_attempted: boolean; quality_score: number | null; score_breakdown: import("./rubric").Breakdown | null; book_highlight: boolean;
  submitted_at: string | null; updated_at: string;
};
type StationRow = Station & {
  unlock_code: string; is_locked: boolean; unlocked_at: string | null; clue_released: boolean;
  speed_trivia: { question: string; answer: string; options: string[] };
};
export type Database = {
  public: {
    Tables: {
      students: Table<Student & { created_at: string }>;
      stations: Table<StationRow>;
      submissions: Table<SubmissionRow>;
      squad_bonuses: Table<{ id: string; kita: string; station_number: number; bonus_xp: number; completed_at: string }>;
      final_summaries: Table<Summary & { id: string; created_at: string }>;
      app_settings: Table<Settings & { id: number; updated_at: string }>;
      device_aliases: Table<{ device_id: string; student_id: string; created_at: string }>;
      book_photo_picks: Table<{ photo_id: string; submission_id: string; station_number: number; pick: "use" | "hero" | "no"; updated_at: string }>;
      student_booklets: Table<{ student_id: string; inputs_hash: string; narrative: Record<string, { body: string[]; thread: string; fallback?: boolean }>; manifest: unknown; created_at: string; updated_at: string }>;
      student_unlocks: Table<{ student_id: string; station_number: number; unlocked_at: string }>;
      rate_limits: Table<{ key: string; window_start: string; hits: number }>;
      push_subscriptions: Table<{ endpoint: string; student_id: string; p256dh: string; auth: string; created_at: string }>;
      class_messages: Table<{ kita: string; message: string; updated_at: string }>;
      code_cracks: Table<{ station_number: number; kita: string; student_id: string | null; bonus_xp: number; cracked_at: string }>;
      early_games: Table<{ student_id: string; released_at: string | null; shown_at: string | null; question_at: string | null; question_index: number | null; resolved_at: string | null; passed: boolean | null; penalty_xp: number; created_at: string }>;
      daily_plans: Table<{ day: string; admin_items: string[] | null; teacher_items: string[] | null; updated_at: string }>;
      practice_submissions: Table<{ id: string; student_id: string; source_citation_text: string; source_own_words_text: string; answers: Record<string, string>; takeaway_text: string; photo_web_url: string | null; photo_print_url: string | null; photo_caption: string; created_at: string; updated_at: string }>;
      staff_push_subscriptions: Table<{ endpoint: string; role: string; p256dh: string; auth: string; created_at: string }>;
    };
    Views: Record<string, never>;
    Functions: {
      consume_rate_limit: { Args: { p_key: string; p_limit: number; p_seconds: number }; Returns: boolean };
      set_mvp: { Args: { p_submission: string; p_award: boolean; p_category?: string | null }; Returns: undefined };
      resolve_early_game: { Args: { p_student: string; p_passed: boolean; p_penalty?: number }; Returns: number };
      award_code_crack: { Args: { p_student: string; p_station: number; p_bonus?: number }; Returns: boolean };
      award_mvp_to_student: { Args: { p_student: string; p_station: number; p_category?: string | null }; Returns: undefined };
      attempt_trivia: { Args: { p_student: string; p_station: number; p_answer: string }; Returns: { correct: boolean; answer: string } };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
