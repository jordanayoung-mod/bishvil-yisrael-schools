/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, HttpError, identity, json, rate } from "@/lib/server";

const subscription = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) })
});
export const POST = api(async req => {
  const id = await identity(req);
  await rate(`push:${id}`, 20);
  const sub = await body(req, subscription);
  const student = checked(await db().from("students").select("id").eq("id", id).maybeSingle(), true);
  if (!student) throw new HttpError(403, "צריך להיכנס למסע לפני הפעלת התראות.");
  checked(await db().from("push_subscriptions").upsert({ endpoint: sub.endpoint, student_id: id, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" }), true);
  return json({ ok: true });
});
export const DELETE = api(async req => {
  const id = await identity(req);
  const { endpoint } = await body(req, z.object({ endpoint: z.string().url().max(1000) }));
  checked(await db().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("student_id", id), true);
  return json({ ok: true });
});
