import { z } from "zod";
import { api, body, ownerOnly } from "@/lib/server/api";
import { newAgentToken, revokeAgentToken } from "@/lib/server/auth";

// Agent tokens are shown once, when they're made.
export const POST = api(async (req, { who }) => {
  ownerOnly(who);
  const { name } = z.object({ name: z.string().max(60).optional() }).parse(await body(req).catch(() => ({})));
  return { token: newAgentToken(name) };
});
export const DELETE = api((req, { who }) => {
  ownerOnly(who);
  revokeAgentToken(req.nextUrl.searchParams.get("id") ?? undefined);
  return { ok: true };
});
