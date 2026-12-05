import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { usePostVersion } from "@/lib/server/videos";

const Use = z.object({ versionId: z.string().nullable() });
export const POST = api<{ id: string }>(async (req, { params }) => usePostVersion(params.id, Use.parse(await body(req)).versionId));
