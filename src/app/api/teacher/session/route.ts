/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { api, body, checkLogin, HttpError, json, rate, teacherCookie } from "@/lib/server";
import { KITOT } from "@/lib/types";

const login = z.discriminatedUnion("role", [
  z.object({ role: z.literal("admin"), pin: z.string().min(4).max(128) }),
  z.object({ role: z.literal("teacher"), pin: z.string().min(4).max(128), kita: z.enum(KITOT).optional() })
]);
export const POST = api(async req => {
  // The host must overwrite x-forwarded-for; never expose the app server directly.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  // A school shares one address, so the limit has to leave room for a whole staff room signing in.
  await rate(`teacher-login:${createHash("sha256").update(ip).digest("hex")}`, 40, 900);
  const input = await body(req, login);
  const result = checkLogin(input);
  if (!result.valid) throw new HttpError(403, "קוד הצוות אינו נכון.");
  // Teacher code accepted but the class is not chosen yet: no session until they pick their class.
  if (!result.access) return json({ ok: true, needsClass: true });
  await teacherCookie(result.access);
  return json({ ok: true, role: result.access.role });
});
export const DELETE = api(async () => {
  (await cookies()).delete("by-teacher");
  return json({ ok: true });
});
