import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { getFeedPost } from "@/lib/server/feed";
import { createVideo } from "@/lib/server/videos";

const ToIdea = z.object({ postId: z.string(), format: z.enum(["short", "long"]).optional(), title: z.string().max(300).optional() });
export const POST = api(async (req) => {
  const a = ToIdea.parse(await body(req));
  const p = getFeedPost(a.postId);
  const firstLine = p.title.split("\n")[0].replace(/#\w+/g, "").trim();
  return createVideo({
    title: a.title || firstLine.slice(0, 100) || `Idea from @${p.handle.replace(/^@/, "")}`,
    format: a.format ?? (p.format === "long" ? "long" : "short"),
    sourceUrl: p.url,
    sourceTitle: p.title.slice(0, 1000),
    sourceCreator: p.handle,
  });
});
