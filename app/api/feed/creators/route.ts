import { z } from "zod";
import { after } from "next/server";
import { api, body } from "@/lib/server/api";
import { addCreator, listCreators, refreshCreator } from "@/lib/server/feed";

export const GET = api(() => listCreators());
const Add = z.object({ profile: z.string().min(2).max(300), platform: z.enum(["instagram", "tiktok", "youtube", "x"]).optional() });
export const POST = api(async (req) => {
  const a = Add.parse(await body(req));
  const r = addCreator(a.profile, a.platform);
  // Read their posts in the background; the page refreshes itself.
  if (!r.existed) after(() => refreshCreator(r.id).catch(() => null));
  return { ...r, creators: listCreators() };
});
