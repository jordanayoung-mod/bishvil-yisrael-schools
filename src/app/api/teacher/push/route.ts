/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, json, roleToken, teacher } from "@/lib/server";

const subscription = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) })
});
// Staff phones that want the morning reminder. The role comes from the login, never from the request.
export const POST = api(async req => {
  const access = await teacher();
  const sub = await body(req, subscription);
  checked(await db().from("staff_push_subscriptions").upsert({ endpoint: sub.endpoint, role: roleToken(access), p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" }), true);
  return json({ ok: true });
});
export const DELETE = api(async req => {
  const access = await teacher();
  const { endpoint } = await body(req, z.object({ endpoint: z.string().url().max(1000) }));
  checked(await db().from("staff_push_subscriptions").delete().eq("endpoint", endpoint).eq("role", roleToken(access)), true);
  return json({ ok: true });
});
