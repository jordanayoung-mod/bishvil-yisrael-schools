/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, body, checked, db, identity, json, rate, HttpError } from "@/lib/server";
import { KITOT } from "@/lib/types";
export const POST = api(async req => {
  const id = await identity(req);
  await rate(`enroll:${id}`, 5);
  const data = await body(req, z.object({ full_name: z.string().trim().min(2).max(100), kita: z.enum(KITOT) }));
  const existing = checked(await db().from("students").select("id").eq("id", id).maybeSingle(), true);
  if (existing) throw new HttpError(409, "כבר נוצר פרופיל למכשיר הזה. לשינוי כיתה פנה למחנך.");
  checked(await db().from("students").insert({ id, ...data }), true);
  return json({ ok: true });
});
