import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { getVideo, setArchived, setPosted, setReady } from "@/lib/server/videos";

const Status = z.object({ posted: z.boolean().optional(), ready: z.boolean().optional(), archived: z.boolean().optional() });
export const POST = api<{ id: string }>(async (req, { params }) => {
  const s = Status.parse(await body(req));
  if (s.ready !== undefined) setReady(params.id, s.ready);
  if (s.posted !== undefined) setPosted(params.id, s.posted);
  if (s.archived !== undefined) setArchived(params.id, s.archived);
  return getVideo(params.id);
});
