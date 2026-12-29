/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Teacher/admin only: builds one student's booklet as an editable PowerPoint file. A class teacher may only build their own class.
import { z } from "zod";
import { api, body, checked, classOf, db, HttpError, rate, teacher } from "@/lib/server";
import { buildBooklet } from "@/lib/booklet";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export const POST = api(async req => {
  const access = await teacher();
  const { studentId, regenerate } = await body(req, z.object({ studentId: z.string().uuid(), regenerate: z.boolean().optional() }));
  await rate(`booklet:${access.role === "admin" ? "admin" : access.kita}`, 400, 3600);
  const kita = classOf(access);
  if (kita) {
    const row = checked(await db().from("students").select("kita").eq("id", studentId).maybeSingle(), true);
    if (!row || row.kita !== kita) throw new HttpError(403, "אפשר להפיק חוברת רק לתלמידים מהכיתה שלך.");
  }
  const result = await buildBooklet(studentId, !!regenerate);
  const ascii = `bishvil-yisrael-${studentId.slice(0, 8)}.pptx`;
  return new Response(new Uint8Array(result.file), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
    "X-Booklet-Cached": result.cached ? "1" : "0"
  } });
});
