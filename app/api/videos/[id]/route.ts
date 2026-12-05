import { z } from "zod";
import { api, body, ownerOnly } from "@/lib/server/api";
import { deleteVideo, reorder, updateVideo, videoDetail } from "@/lib/server/videos";
import { hasAi } from "@/lib/server/ai";

export const GET = api<{ id: string }>((_req, { params }) => ({ ...videoDetail(params.id), hasAi: hasAi() }));

const Patch = z.object({
  title: z.string().max(300).optional(),
  format: z.enum(["short", "long"]).optional(),
  script: z.string().max(200000).optional(),
  notes: z.string().max(100000).optional(),
  sourceUrl: z.string().url().nullable().optional(),
  position: z.number().optional(),
  post: z.record(z.string(), z.object({ fields: z.record(z.string(), z.string()).optional(), link: z.string().optional(), postedAt: z.number().nullable().optional() })).optional(),
});
export const PATCH = api<{ id: string }>(async (req, { params, who }) => {
  const { position, post, ...patch } = Patch.parse(await body(req));
  if (position !== undefined) reorder(params.id, position);
  return updateVideo(params.id, { ...patch, post: post as never }, who === "agent" ? "agent" : "you");
});
export const DELETE = api<{ id: string }>(async (_req, { params, who }) => {
  ownerOnly(who);
  await deleteVideo(params.id);
  return { ok: true };
});
