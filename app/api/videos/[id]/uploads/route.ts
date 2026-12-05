import { z } from "zod";
import { api, appUrl, body } from "@/lib/server/api";
import { createUpload, finishUpload } from "@/lib/server/videos";
import { notify } from "@/lib/server/notify";

// Step 1: { kind, name, contentType } gives an upload URL to PUT the file to.
// Step 2: { finish: uploadId, ...details } makes the version.
const Start = z.object({ kind: z.enum(["edit", "thumbnail"]), name: z.string().min(1).max(200), contentType: z.string().optional(), viaApp: z.boolean().optional() });
const Finish = z.object({
  finish: z.string().min(10),
  name: z.string().max(200).optional(),
  note: z.string().max(2000).nullable().optional(),
  duration: z.number().positive().nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
});
export const POST = api<{ id: string }>(async (req, { params, who }) => {
  const b = await body<Record<string, unknown>>(req);
  if (b.finish) {
    const f = Finish.parse(b);
    const r = await finishUpload(f.finish, f, who === "agent" ? "agent" : "you");
    if (r.kind === "edit" && who === "agent")
      await notify("agent", `Edit v${r.version.number} is ready to review`, r.version.note, `/videos/${params.id}?tab=edit&v=${r.version.number}`);
    return r;
  }
  const s = Start.parse(b);
  return createUpload(params.id, s.kind, s.name, s.contentType, appUrl(req), s.viaApp);
});
