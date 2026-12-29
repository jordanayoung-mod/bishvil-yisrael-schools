/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { shabbatActive, stationOpenForStudent } from "./rules";
import { KITOT, type Kita } from "./types";
import type { Database } from "./database";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new HttpError(503, "השירות עדיין לא הוגדר. פנה למחנך.");
  return value;
}
export function db() {
  return createClient<Database>(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
type DbResult<T> = { data: T; error: { message: string } | null };
export function checked<T>(result: DbResult<T>): NonNullable<T>;
export function checked<T>(result: DbResult<T>, allowEmpty: true): T;
export function checked<T>(result: DbResult<T>, allowEmpty = false): T | NonNullable<T> {
  if (result.error) throw new HttpError(502, "הפעולה לא נשמרה בשרת. נסה שוב.");
  if (!allowEmpty && result.data == null) throw new HttpError(404, "הנתונים המבוקשים לא נמצאו.");
  return result.data;
}
export async function identity(req: Request): Promise<string> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new HttpError(401, "צריך להתחבר מחדש.");
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "החיבור פג. היכנס מחדש.");
  // A phone that signed up twice (or a borrowed phone) is linked to the student's real profile, so it sees the same progress.
  const alias = await db().from("device_aliases").select("student_id").eq("device_id", data.user.id).maybeSingle();
  return alias.data?.student_id ?? data.user.id;
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(req.url).origin !== origin) throw new HttpError(403, "הבקשה לא אושרה.");
}
export async function body<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  if (!req.body) throw new HttpError(400, "הבקשה ריקה.");
  const reader = req.body.getReader(), chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 200_000) { await reader.cancel(); throw new HttpError(413, "הבקשה גדולה מדי."); }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new HttpError(400, "הבקשה אינה תקינה."); }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "חלק מהשדות חסרים או אינם תקינים.");
  return parsed.data;
}
export async function rate(key: string, limit = 20, seconds = 3600) {
  const allowed = checked(await db().rpc("consume_rate_limit", { p_key: key, p_limit: limit, p_seconds: seconds }));
  if (!allowed) throw new HttpError(429, key === "ai-global-daily"
    ? "מכסת הבדיקות להיום הושלמה. הטיוטה שמורה אצלך; נמשיך מחר."
    : "יותר מדי ניסיונות. קח הפסקה קצרה ונסה שוב.");
}
export async function allRows<T>(fetchPage: (from: number, to: number) => PromiseLike<DbResult<T[] | null>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 20000; from += 500) {
    const page = checked(await fetchPage(from, from + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
  throw new HttpError(413, "כמות הנתונים גדולה מדי. נדרש סינון בצד השרת.");
}
export async function ensureEditing(studentId?: string, station?: number) {
  const settings = checked(await db().from("app_settings").select("*").eq("id", 1).single());
  if (shabbatActive(settings.shabbat_mode_active)) throw new HttpError(423, "שבת שלום. חוזרים לכתיבה במוצאי שבת.");
  if (studentId && station) {
    const stop = checked(await db().from("stations").select("is_locked,unlocked_at,clue_released").eq("station_number", station).single());
    const unlock = checked(await db().from("student_unlocks").select("unlocked_at").eq("student_id", studentId).eq("station_number", station).maybeSingle(), true);
    const passed = checked(await db().from("submissions").select("submitted_at,updated_at").eq("student_id", studentId).eq("station_number", station).eq("ai_gatekeeper_passed", true).maybeSingle(), true);
    const open = stationOpenForStudent({ globalLocked: stop.is_locked, ownUnlockAt: stop.clue_released ? unlock?.unlocked_at ?? null : null, submittedAt: passed ? (passed.submitted_at ?? passed.updated_at) : null });
    if (!open) throw new HttpError(403, stop.is_locked && !stop.clue_released ? "התחנה עוד לא נפתחה. היא תיפתח כשהמחנך יאשר." : passed ? "התחנה נסגרה אחרי ההגשה. הזן שוב את הקוד כדי לפתוח אותה." : "התחנה נעולה. בקש קוד מהמחנך.");
    return stop.is_locked ? (unlock?.unlocked_at as string | undefined) ?? null : stop.unlocked_at as string | null;
  }
  return null;
}
const sign = (value: string) => createHmac("sha256", env("SUPABASE_SERVICE_ROLE_KEY")).update(value).digest("hex");
export function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a), bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
export type Access = { role: "admin" } | { role: "class"; kita: Kita };
const ROLE_TOKENS = ["admin", ...KITOT.map((_, i) => `k${i + 1}`)];
export const roleToken = (access: Access) => access.role === "admin" ? "admin" : `k${KITOT.indexOf(access.kita) + 1}`;
// Who is logged in: an admin (whole grade) or a class teacher (own class only). Every teacher route must use this.
export async function teacher(): Promise<Access> {
  const value = (await cookies()).get("by-teacher")?.value;
  if (!value) throw new HttpError(401, "נדרשת כניסת צוות.");
  const [expires, token, signature] = value.split(".");
  if (!signature || !ROLE_TOKENS.includes(token) || Number(expires) < Date.now() || !safeEqual(sign(`${expires}.${token}`), signature))
    throw new HttpError(401, "כניסת הצוות פגה.");
  return token === "admin" ? { role: "admin" } : { role: "class", kita: KITOT[Number(token.slice(1)) - 1] };
}
export function requireAdmin(access: Access) {
  if (access.role !== "admin") throw new HttpError(403, "הפעולה הזאת שמורה להנהלה.");
}
export function classOf(access: Access): Kita | null { return access.role === "class" ? access.kita : null; }
export async function teacherCookie(access: Access) {
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  (await cookies()).set("by-teacher", `${expires}.${roleToken(access)}.${sign(`${expires}.${roleToken(access)}`)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 28800
  });
}
// Two ways in. Admin (whole grade) has its own code. A class teacher uses the shared teacher code and then says which class is theirs.
export type Login = { role: "admin"; pin: string } | { role: "teacher"; pin: string; kita?: Kita };
export function checkLogin(login: Login): { valid: boolean; access?: Access } {
  if (login.role === "admin") return safeEqual(login.pin, env("TEACHER_ADMIN_PIN")) ? { valid: true, access: { role: "admin" } } : { valid: false };
  if (!safeEqual(login.pin, env("TEACHER_CODE"))) return { valid: false };
  return login.kita ? { valid: true, access: { role: "class", kita: login.kita } } : { valid: true };
}
export function api(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      if (req.method !== "GET") sameOrigin(req);
      return await handler(req);
    } catch (error) {
      if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
      console.error("API failure", error instanceof Error ? error.name : "UnknownError");
      return NextResponse.json({ error: "השרת לא הצליח להשלים את הפעולה. נסה שוב." }, { status: 500 });
    }
  };
}
export function json(value: unknown) {
  return NextResponse.json(value, { headers: { "Cache-Control": "no-store" } });
}
