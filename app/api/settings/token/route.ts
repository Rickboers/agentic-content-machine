import { api } from "@/lib/server/api";
import { newAgentToken, revokeAgentToken } from "@/lib/server/auth";

// The agent token is shown once, when it is made.
export const POST = api((_req, { who }) => {
  if (who !== "owner") return Response.json({ error: "Only the owner can make tokens." }, { status: 403 });
  return { token: newAgentToken() };
});
export const DELETE = api((_req, { who }) => {
  if (who !== "owner") return Response.json({ error: "Only the owner can revoke tokens." }, { status: 403 });
  revokeAgentToken();
  return { ok: true };
});
