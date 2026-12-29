/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { api, body, ensureEditing, env, identity, json, rate } from "@/lib/server";
import { publicUrl, r2 } from "@/lib/storage-server";
export const POST = api(async req => {
  const id = await identity(req);
  await rate(`upload:${id}`, 100);
  const input = await body(req, z.object({
    station_number: z.number().int().min(0).max(10),
    kind: z.enum(["web", "web-jpeg", "print", "side-photo", "side-photo-jpeg", "side-audio", "side-audio-mp4", "side-audio-ogg"])
  }));
  // Station 0 is the practice station: always open, apart from the Shabbat pause.
  if (input.station_number === 0) await ensureEditing(); else await ensureEditing(id, input.station_number);
  const formats = { web: ["webp", "image/webp"], "web-jpeg": ["jpg", "image/jpeg"], print: ["jpg", "image/jpeg"],
    "side-photo": ["webp", "image/webp"], "side-photo-jpeg": ["jpg", "image/jpeg"], "side-audio": ["webm", "audio/webm"],
    "side-audio-mp4": ["m4a", "audio/mp4"], "side-audio-ogg": ["ogg", "audio/ogg"] } as const;
  const [ext, contentType] = formats[input.kind];
  const key = `${id}/${input.station_number}/${input.kind}-${crypto.randomUUID()}.${ext}`;
  const uploadUrl = await getSignedUrl(r2(), new PutObjectCommand({
    Bucket: env("R2_BUCKET_NAME"), Key: key, ContentType: contentType
  }), { expiresIn: 300 });
  return json({ uploadUrl, publicUrl: publicUrl(key), contentType });
});
