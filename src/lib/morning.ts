/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { checked, db } from "./server";
import { defaultPlan, liveChecks, type Audience, type Stats } from "./daily";
import { KITOT, type Kita } from "./types";

// Live numbers for one class (kita) or the whole grade (null), used by the automatic checks in the morning plan.
export async function statsFor(kita: Kita | null): Promise<Stats> {
  const students = checked(await (kita ? db().from("students").select("id").eq("kita", kita) : db().from("students").select("id")), true) ?? [];
  const ids = new Set(students.map(s => s.id));
  const submissions = checked(await db().from("submissions").select("student_id,station_number,is_stop_mvp,teacher_flagged").eq("ai_gatekeeper_passed", true), true) ?? [];
  const mine = submissions.filter(s => ids.has(s.student_id));
  const stats: Stats = { missing: {}, submitted: {}, mvpAwarded: {}, alerts: mine.filter(s => s.teacher_flagged).length, scope: kita ? "בכיתה" : "בשכבה" };
  for (let n = 1; n <= 10; n++) {
    const here = mine.filter(s => s.station_number === n);
    stats.submitted[n] = here.length;
    stats.missing[n] = Math.max(0, ids.size - here.length);
    stats.mvpAwarded[n] = here.filter(s => s.is_stop_mvp).length;
  }
  return stats;
}

// The plan for a day: the admin's saved list if there is one, otherwise the built-in one.
export async function planItems(day: string, audience: Audience): Promise<string[]> {
  const row = checked(await db().from("daily_plans").select("admin_items,teacher_items").eq("day", day).maybeSingle(), true);
  const saved = audience === "admin" ? row?.admin_items : row?.teacher_items;
  return Array.isArray(saved) ? saved : defaultPlan(day, audience);
}

export function morningMessage(day: string, plan: string[], checks: string[]) {
  const total = plan.length + checks.length;
  const first = plan[0] ?? checks[0] ?? "";
  return { title: "בוקר טוב! המשימות להיום", body: `${total} משימות. הראשונה: ${first}`.slice(0, 180), url: "/teacher" };
}

export const MORNING_ROLES: { role: string; audience: Audience; kita: Kita | null }[] = [
  { role: "admin", audience: "admin", kita: null },
  ...KITOT.map((kita, i) => ({ role: `k${i + 1}`, audience: "teacher" as const, kita }))
];
export { liveChecks };
