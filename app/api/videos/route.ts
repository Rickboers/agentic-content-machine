import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { createVideo, listVideos, pipeline } from "@/lib/server/videos";
import { STAGE_IDS, type Stage } from "@/lib/types";
import { hasAi } from "@/lib/server/ai";

export const GET = api((req) => ({
  videos: listVideos({ archived: req.nextUrl.searchParams.get("archived") === "1" }),
  pipeline: pipeline(),
  hasAi: hasAi(),
}));

const Create = z.object({
  title: z.string().min(1).max(300),
  format: z.enum(["short", "long"]).optional(),
  stage: z.enum(STAGE_IDS as [Stage, ...Stage[]]).optional(),
  notes: z.string().max(100000).optional(),
  script: z.string().max(200000).optional(),
  sourceUrl: z.string().url().optional().nullable(),
});
export const POST = api(async (req) => createVideo(Create.parse(await body(req))));
