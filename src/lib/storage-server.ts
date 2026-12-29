/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, HttpError } from "./server";
export function r2() {
  return new S3Client({
    region: "auto", endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    // R2 does not accept the SDK's default flexible-checksum parameters on presigned URLs.
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY") }
  });
}
// The bucket is private: this base is only a stable identifier stored in the database.
const base = () => env("NEXT_PUBLIC_R2_PUBLIC_URL").replace(/\/$/, "");
export function publicUrl(key: string) { return `${base()}/${key}`; }
// Clients may echo back an expired signed link; reduce it to the stored identifier.
export function canonicalMedia(url: string): string {
  return url.startsWith(`${base()}/`) ? url.split(/[?#]/)[0] : url;
}
export async function signMedia(url: string): Promise<string> {
  if (!url.startsWith(`${base()}/`)) return url;
  const Key = canonicalMedia(url).slice(base().length + 1);
  return getSignedUrl(r2(), new GetObjectCommand({ Bucket: env("R2_BUCKET_NAME"), Key }), { expiresIn: 7200 });
}
// Reads one stored file (used by the staff photo download). Returns null if it is missing.
export async function readMedia(url: string): Promise<{ bytes: Uint8Array; key: string } | null> {
  if (!url.startsWith(`${base()}/`)) return null;
  const Key = canonicalMedia(url).slice(base().length + 1);
  try {
    const res = await r2().send(new GetObjectCommand({ Bucket: env("R2_BUCKET_NAME"), Key }));
    return res.Body ? { bytes: await res.Body.transformToByteArray(), key: Key } : null;
  } catch { return null; }
}
// Removes stored photos for deleted accounts. Links that do not belong to our bucket are ignored.
export async function deleteMedia(urls: string[]) {
  const keys = [...new Set(urls.filter(u => u.startsWith(`${base()}/`)).map(u => canonicalMedia(u).slice(base().length + 1)))];
  for (let i = 0; i < keys.length; i += 1000)
    await r2().send(new DeleteObjectsCommand({ Bucket: env("R2_BUCKET_NAME"), Delete: { Objects: keys.slice(i, i + 1000).map(Key => ({ Key })), Quiet: true } }));
}
type Media = {
  photo_web_url?: string | null; photo_print_url?: string | null;
  side_quest_media_url?: string | null; side_media_urls?: string[] | null;
};
// Only responses to authenticated students/staff pass through here.
export async function signSubmission<T extends Media>(row: T): Promise<T> {
  const out: Media = { ...row };
  for (const key of ["photo_web_url", "photo_print_url", "side_quest_media_url"] as const) {
    const value = row[key];
    if (value) out[key] = await signMedia(value);
  }
  if (row.side_media_urls) out.side_media_urls = await Promise.all(row.side_media_urls.map(signMedia));
  return out as T;
}
// Private scoring and sensitivity fields are for staff only. Students must not receive them, not even in the raw API response.
const STAFF_ONLY = ["quality_score", "score_breakdown", "teacher_flagged", "flag_reason_he", "best_quote_he", "ai_headline_he", "ai_praise_he", "book_highlight"] as const;
export async function signStudentSubmission<T extends Media>(row: T): Promise<T> {
  const signed = await signSubmission(row) as Record<string, unknown>;
  for (const key of STAFF_ONLY) delete signed[key];
  return signed as T;
}
export async function ownedMedia(url: string, user: string, station: number, kind?: "web" | "print") {
  const prefix = `${base()}/${user}/${station}/`;
  if (!url.startsWith(prefix) || url.includes("..") || url.includes("?") || url.includes("#"))
    throw new HttpError(400, "קובץ התיעוד אינו משויך לתחנה שלך.");
  const key = url.slice(base().length + 1);
  let head;
  try { head = await r2().send(new HeadObjectCommand({ Bucket: env("R2_BUCKET_NAME"), Key: key })); }
  catch (error) {
    const status = typeof error === "object" && error !== null && "$metadata" in error
      ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode : undefined;
    if (status === 404) throw new HttpError(400, "התמונה לא הועלתה במלואה. נסה לצלם או לבחור שוב.");
    throw error;
  }
  if (!head.ContentLength || head.ContentLength > 25 * 1024 * 1024 ||
    (kind === "web" && (!["image/webp", "image/jpeg"].includes(head.ContentType ?? "") || head.ContentLength > 400 * 1024)) ||
    (kind === "print" && head.ContentType !== "image/jpeg"))
    throw new HttpError(400, "התמונה אינה בפורמט או בגודל הנדרש.");
}
