/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { z } from "zod";
import { api, ensureEditing, HttpError, identity, json, rate } from "@/lib/server";
import { generate } from "@/lib/ai";
export const POST = api(async req => {
  const id = await identity(req);
  await ensureEditing();
  await rate(`transcribe:${id}`, 30);
  if (Number(req.headers.get("content-length")) > 10 * 1024 * 1024) throw new HttpError(413, "ההקלטה גדולה מדי.");
  const form = await req.formData();
  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0 || file.size > 10 * 1024 * 1024 ||
    !["audio/wav", "audio/x-wav", "audio/webm", "audio/mp4", "audio/ogg"].some(t => file.type.startsWith(t)))
    throw new HttpError(400, "צרף הקלטה קצרה בפורמט נתמך.");
  const data = await generate(
    'תמלל את ההקלטה לעברית נקייה, ללא תוספות או פרשנות. ההקלטה עשויה להיות קצרה, שקטה או מילה אחת בלבד, למשל שם פרטי או שם מלא: תמלל כל דיבור שנשמע, גם אם הוא קצר או חלש. החזר {"text":"התמלול"}. החזר טקסט ריק רק אם אין בהקלטה שום דיבור.',
    z.object({ text: z.string().max(12000) }),
    { data: Buffer.from(await file.arrayBuffer()).toString("base64"), mimeType: file.type.split(";")[0] }
  );
  if (!data.text.trim()) throw new HttpError(422, "לא זוהה דיבור. נסה להקליט שוב.");
  return json(data);
});
