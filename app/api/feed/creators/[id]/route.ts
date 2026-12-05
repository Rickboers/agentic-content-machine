import { api } from "@/lib/server/api";
import { removeCreator } from "@/lib/server/feed";

export const DELETE = api<{ id: string }>((_req, { params }) => {
  removeCreator(params.id);
  return { ok: true };
});
