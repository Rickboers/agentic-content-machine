import { api } from "@/lib/server/api";
import { testPush } from "@/lib/server/notify";

export const POST = api(async () => {
  await testPush();
  return { ok: true };
});
