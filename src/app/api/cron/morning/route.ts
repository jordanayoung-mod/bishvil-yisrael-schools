/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { api, env, HttpError, json, safeEqual } from "@/lib/server";
import { sendStaffPush } from "@/lib/push";
import { EVENT_DAYS, israelDay } from "@/lib/daily";
import { liveChecks, MORNING_ROLES, morningMessage, planItems, statsFor } from "@/lib/morning";

// Called by Vercel Cron every morning. Vercel sends "Authorization: Bearer <CRON_SECRET>".
export const GET = api(async req => {
  const header = req.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${env("CRON_SECRET")}`)) throw new HttpError(401, "לא מורשה.");
  const day = israelDay();
  if (!EVENT_DAYS.includes(day)) return json({ skipped: "not a trip day", day });
  const results: Record<string, { sent: number; failed: number }> = {};
  for (const { role, audience, kita } of MORNING_ROLES) {
    const [plan, stats] = await Promise.all([planItems(day, audience), statsFor(kita)]);
    results[role] = await sendStaffPush(role, morningMessage(day, plan, liveChecks(day, stats)));
  }
  return json({ day, results });
});
