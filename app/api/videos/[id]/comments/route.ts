import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { addComment, listComments } from "@/lib/server/videos";

export const GET = api<{ id: string }>((_req, { params }) => listComments(params.id));
const Add = z.object({
  body: z.string().min(1).max(5000),
  target: z.enum(["script", "edit"]).optional(),
  versionId: z.string().nullable().optional(),
  atSeconds: z.number().min(0).nullable().optional(),
  quote: z.string().max(1000).nullable().optional(),
});
export const POST = api<{ id: string }>(async (req, { params, who }) => addComment(params.id, Add.parse(await body(req)), who === "agent" ? "agent" : "you"));
