/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// Teacher/admin only: the four fonts the booklet uses, to install once on the computer that opens the PowerPoint file.
import { teacher } from "@/lib/server";
import { fontFiles } from "@/lib/booklet/assets";
import { ZipWriter } from "@/lib/zip";

export const dynamic = "force-dynamic";

export async function GET() {
  try { await teacher(); } catch { return new Response("Unauthorized", { status: 401 }); }
  const zip = new ZipWriter(), parts: Uint8Array[] = [];
  for (const f of await fontFiles()) parts.push(zip.add(f.name, new Uint8Array(f.data)));
  parts.push(zip.finish());
  return new Response(new Blob(parts as BlobPart[]), { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="bishvil-yisrael-booklet-fonts.zip"', "Cache-Control": "no-store" } });
}
