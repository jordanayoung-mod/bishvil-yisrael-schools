/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import "server-only";
import * as webpush from "web-push";
import { checked, db, env } from "./server";

export type PushMessage = { title: string; body: string; url?: string };
type Target = { endpoint: string; p256dh: string; auth: string };
type Table = "push_subscriptions" | "staff_push_subscriptions";

// Sends to the given phones in small batches and returns how many arrived. Dead subscriptions are removed from the table.
async function deliver(targets: Target[], message: PushMessage, table: Table): Promise<{ sent: number; failed: number }> {
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("NEXT_PUBLIC_VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
  const payload = JSON.stringify({ url: "/", ...message });
  const gone: string[] = [];
  let sent = 0, failed = 0;
  for (let i = 0; i < targets.length; i += 25) {
    await Promise.all(targets.slice(i, i + 25).map(async sub => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600 });
        sent++;
      } catch (error) {
        failed++;
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(sub.endpoint);
      }
    }));
  }
  if (gone.length) await db().from(table).delete().in("endpoint", gone);
  return { sent, failed };
}

// Notification to student phones: everyone, or only the given students.
export async function sendPush(message: PushMessage, studentIds?: string[]): Promise<{ sent: number; failed: number }> {
  if (studentIds && !studentIds.length) return { sent: 0, failed: 0 };
  let query = db().from("push_subscriptions").select("endpoint,p256dh,auth");
  if (studentIds) query = query.in("student_id", studentIds);
  return deliver(checked(await query, true) ?? [], message, "push_subscriptions");
}

// Notification to staff phones that asked for the morning reminder, for one role ('admin' or 'k1'..'k4').
export async function sendStaffPush(role: string, message: PushMessage): Promise<{ sent: number; failed: number }> {
  const targets = checked(await db().from("staff_push_subscriptions").select("endpoint,p256dh,auth").eq("role", role), true) ?? [];
  return deliver(targets, message, "staff_push_subscriptions");
}

export async function subscriberCount(studentIds?: string[]): Promise<number> {
  if (studentIds && !studentIds.length) return 0;
  let query = db().from("push_subscriptions").select("endpoint", { count: "exact", head: true });
  if (studentIds) query = query.in("student_id", studentIds);
  const { count } = await query;
  return count ?? 0;
}
