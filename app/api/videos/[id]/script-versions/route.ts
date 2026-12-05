import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { listScriptVersions, restoreScriptVersion, saveScriptVersion } from "@/lib/server/videos";

export const GET = api<{ id: string }>((_req, { params }) => listScriptVersions(params.id));
const Save = z.object({ note: z.string().max(500).optional(), restore: z.string().optional() });
export const POST = api<{ id: string }>(async (req, { params, who }) => {
  const b = Save.parse(await body(req));
  if (b.restore) return restoreScriptVersion(params.id, b.restore);
  return saveScriptVersion(params.id, b.note ?? null, who === "agent" ? "agent" : "you");
});
