// Notifications: the bell in the app, and a push to every device that allowed it.
import * as webpush from "web-push";
import type { Notification, Settings } from "@/lib/types";
import { all, get, run } from "./db";
import { getSettings, internal } from "./settings";
import { isAppPath } from "./api";

export type Kind = keyof Settings["notify"] | "agent" | "system";

function vapid() {
  let keys = internal.get<{ publicKey: string; privateKey: string }>("vapid");
  if (!keys) {
    keys = webpush.generateVAPIDKeys();
    internal.set("vapid", keys);
  }
  return keys;
}
export const vapidPublicKey = () => vapid().publicKey;

export function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string | null) {
  if (!/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw Error("That isn't a push subscription.");
  run(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
    sub.endpoint, sub.keys.p256dh, sub.keys.auth, userAgent?.slice(0, 200) ?? null, Date.now(),
  );
}
export const removePushSubscription = (endpoint: string) => run("DELETE FROM push_subscriptions WHERE endpoint = ?", endpoint);
export const pushDeviceCount = () => get<{ n: number }>("SELECT COUNT(*) AS n FROM push_subscriptions")?.n ?? 0;

async function push(payload: { title: string; body?: string | null; url?: string | null; tag?: string }) {
  const keys = vapid();
  const subject = process.env.VAPID_SUBJECT || "mailto:acm@users.noreply.github.com";
  const subs = all<{ endpoint: string; p256dh: string; auth: string }>("SELECT * FROM push_subscriptions");
  const unread = get<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL")?.n ?? 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ ...payload, badge: unread }),
          { vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 6 * 3600 },
        );
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) removePushSubscription(s.endpoint);
        else console.warn("[acm] push failed", code ?? e);
      }
    }),
  );
}

/** Ring the bell (and devices). Kinds the owner turned off stay quiet. */
export async function notify(kind: Kind, title: string, body?: string | null, url?: string | null) {
  // Notifications only ever open pages inside the app.
  if (url && !isAppPath(url)) url = null;
  const s = getSettings();
  if (kind in s.notify && !s.notify[kind as keyof Settings["notify"]]) return;
  run("INSERT INTO notifications (kind, title, body, url, created_at) VALUES (?, ?, ?, ?, ?)", kind, title.slice(0, 200), body?.slice(0, 1000) ?? null, url ?? null, Date.now());
  run("DELETE FROM notifications WHERE id NOT IN (SELECT id FROM notifications ORDER BY id DESC LIMIT 300)");
  await push({ title, body, url, tag: kind }).catch((e) => console.warn("[acm] push failed", e));
}

export function listNotifications(limit = 50): { items: Notification[]; unread: number } {
  const items = all<{ id: number; kind: string; title: string; body: string | null; url: string | null; created_at: number; read_at: number | null }>(
    "SELECT * FROM notifications ORDER BY id DESC LIMIT ?",
    limit,
  ).map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, url: n.url, createdAt: n.created_at, readAt: n.read_at }));
  const unread = get<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL")?.n ?? 0;
  return { items, unread };
}
export const markAllRead = () => run("UPDATE notifications SET read_at = ? WHERE read_at IS NULL", Date.now());

export async function testPush() {
  await push({ title: "Notifications are on", body: "This device will get check-ins and alerts.", url: "/", tag: "test" });
}
