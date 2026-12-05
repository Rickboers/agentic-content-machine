import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { deleteComment, updateComment } from "@/lib/server/videos";

const Patch = z.object({ body: z.string().max(5000).optional(), reply: z.string().max(5000).nullable().optional(), resolved: z.boolean().optional() });
export const PATCH = api<{ id: string }>(async (req, { params }) => updateComment(params.id, Patch.parse(await body(req))));
export const DELETE = api<{ id: string }>((_req, { params }) => {
  deleteComment(params.id);
  return { ok: true };
});
