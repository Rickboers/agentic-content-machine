import { z } from "zod";
import { api } from "@/lib/server/api";
import { updateVideo } from "@/lib/server/videos";

// Last unsaved typing, sent as the page closes.
const Patch = z.object({ title: z.string().max(300).optional(), script: z.string().max(200000).optional(), notes: z.string().max(100000).optional() });
export const POST = api<{ id: string }>(async (req, { params }) => {
  const text = await req.text();
  updateVideo(params.id, Patch.parse(JSON.parse(text || "{}")));
  return { ok: true };
});
