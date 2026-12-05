import { api } from "@/lib/server/api";
import { listNotifications, markAllRead } from "@/lib/server/notify";

export const GET = api(() => listNotifications());
// Seeing them is reading them.
export const POST = api(() => {
  markAllRead();
  return { ok: true };
});
