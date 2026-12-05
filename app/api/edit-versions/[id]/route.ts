import { z } from "zod";
import { api, body, ownerOnly } from "@/lib/server/api";
import { deleteEditVersion, updateEditVersion } from "@/lib/server/videos";

const Patch = z.object({ note: z.string().max(2000).nullable().optional() });
export const PATCH = api<{ id: string }>(async (req, { params }) => updateEditVersion(params.id, Patch.parse(await body(req))));
export const DELETE = api<{ id: string }>(async (_req, { params, who }) => {
  ownerOnly(who);
  await deleteEditVersion(params.id);
  return { ok: true };
});
