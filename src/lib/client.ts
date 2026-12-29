/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Settings, StationState, Student, Submission, Summary } from "./types";
let client: SupabaseClient | null = null;
export function configured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
export function supabase() {
  if (!configured()) throw new Error("חסרה הגדרת Supabase. יש להשלים את קובץ ההגדרות לפי מדריך ההתקנה.");
  if (!client) client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}
export async function request<T>(url: string, data?: unknown, method?: string, teacher = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (!(data instanceof FormData) && data !== undefined) headers["Content-Type"] = "application/json";
  if (!teacher) {
    const { data: session, error } = await supabase().auth.getSession();
    if (error) throw new Error("החיבור לא פעיל. נסה שוב בעוד רגע.");
    if (!session.session) {
      // Online with no saved login means this phone has lost its session; offline it may just be a connection problem.
      if (navigator.onLine) throw new SessionExpiredError("החיבור פג. היכנס מחדש.");
      throw new Error("החיבור לא פעיל. נסה שוב כשיש קליטה.");
    }
    headers.Authorization = `Bearer ${session.session.access_token}`;
  }
  const response = await fetch(url, {
    method: method ?? (data === undefined ? "GET" : "POST"), headers, cache: "no-store",
    body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && !teacher) throw new SessionExpiredError(result.error ?? "החיבור פג. היכנס מחדש.");
    throw new Error(result.error ?? "הפעולה לא הושלמה. נסה שוב.");
  }
  return result as T;
}
// The server no longer recognises this login (for example the profile was deleted), so the saved login is useless.
export class SessionExpiredError extends Error {}
export type ClassStats = { kita: string; total: number; xp: number; completed: number; stations: Record<string, number> };
export type AppState = {
  student: Student | null; submissions: Submission[]; settings: Settings;
  stations: StationState[]; classes: ClassStats[]; summary: Summary | null; class_message?: string | null;
  code_cracks?: { station_number: number; kita: string }[];
  early_game?: boolean;
};
