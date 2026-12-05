import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { pushDeviceCount, removePushSubscription, savePushSubscription, vapidPublicKey } from "@/lib/server/notify";

export const GET = api(() => ({ publicKey: vapidPublicKey(), devices: pushDeviceCount() }));
const Sub = z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string(), auth: z.string() }) });
export const POST = api(async (req) => {
  savePushSubscription(Sub.parse(await body(req)), req.headers.get("user-agent"));
  return { devices: pushDeviceCount() };
});
export const DELETE = api(async (req) => {
  const { endpoint } = z.object({ endpoint: z.string() }).parse(await body(req));
  removePushSubscription(endpoint);
  return { devices: pushDeviceCount() };
});
