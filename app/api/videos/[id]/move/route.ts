import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { moveVideo } from "@/lib/server/videos";
import { STAGE_IDS, type Stage } from "@/lib/types";

const Move = z.object({ to: z.union([z.enum(STAGE_IDS as [Stage, ...Stage[]]), z.enum(["next", "back"])]) });
export const POST = api<{ id: string }>(async (req, { params }) => moveVideo(params.id, Move.parse(await body(req)).to));
