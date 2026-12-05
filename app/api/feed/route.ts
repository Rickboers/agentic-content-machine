import { api } from "@/lib/server/api";
import { feedPosts, listCreators } from "@/lib/server/feed";
import type { Platform } from "@/lib/types";
import { activeProvider, dataReady } from "@/lib/server/providers";

export const GET = api((req) => {
  const q = req.nextUrl.searchParams;
  const sort = (q.get("sort") ?? "latest") as "latest" | "views" | "ratio" | "engagement";
  return {
    posts: feedPosts({
      days: Number(q.get("days") ?? 30),
      platform: (q.get("platform") ?? "all") as Platform | "all",
      sort,
      q: q.get("q") ?? undefined,
      creatorId: q.get("creator") ?? undefined,
      limit: Math.min(Number(q.get("limit") ?? 200), 500),
    }),
    top: feedPosts({ days: 7, sort: "ratio", limit: 12 }).filter((p) => (p.ratio ?? 0) >= 1.5),
    creators: listCreators(),
    hasKey: dataReady(),
    provider: activeProvider().name,
  };
});
