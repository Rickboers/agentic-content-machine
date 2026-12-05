// YouTube through Google's free YouTube Data API v3. Used for YouTube whenever
// a YOUTUBE_API_KEY is set, since it is free and gives likes and comments too.
import { secret } from "./settings";
import type { FetchedPost } from "./tikhub";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export const hasYouTubeKey = () => !!secret("youtube");

async function yt(path: string, params: Record<string, string>) {
  const key = secret("youtube")!;
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key })}`, {
    signal: AbortSignal.timeout(30000),
  });
  const body = obj(await res.json().catch(() => ({})));
  if (!res.ok) throw Error(`YouTube API: ${String(obj(body.error).message ?? res.status)}`);
  return body;
}

async function channel(handle: string, channelId?: string | null) {
  const id = channelId ?? (/^UC[\w-]{22}$/.test(handle) ? handle : null);
  const params: Record<string, string> = { part: "snippet,statistics,contentDetails" };
  if (id) params.id = id;
  else params.forHandle = handle.startsWith("@") ? handle : `@${handle}`;
  const items = (await yt("channels", params)).items as Obj[] | undefined;
  const c = items?.[0];
  if (!c) throw Error("YouTube channel could not be found.");
  return c;
}

/** ISO 8601 duration (PT1M5S) in seconds. */
function seconds(iso: unknown) {
  const m = String(iso ?? "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  return (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + +(m[4] ?? 0);
}

export async function ytProfile(handle: string, channelId?: string | null) {
  const c = await channel(handle, channelId);
  const sn = obj(c.snippet);
  const thumbs = obj(sn.thumbnails);
  return {
    channelId: String(c.id),
    followers: num(obj(c.statistics).subscriberCount),
    name: (sn.title as string) || null,
    avatar: (obj(thumbs.high).url ?? obj(thumbs.medium).url ?? obj(thumbs.default).url ?? null) as string | null,
  };
}

export async function ytPosts(handle: string, channelId?: string | null): Promise<{ channelId: string; posts: FetchedPost[] }> {
  const c = await channel(handle, channelId);
  const uploads = String(obj(obj(c.contentDetails).relatedPlaylists).uploads ?? "");
  if (!uploads) return { channelId: String(c.id), posts: [] };
  const items = ((await yt("playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "30" })).items ?? []) as Obj[];
  const ids = items.map((i) => String(obj(i.contentDetails).videoId)).filter((id) => /^[-\w]{11}$/.test(id));
  if (!ids.length) return { channelId: String(c.id), posts: [] };
  const videos = ((await yt("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") })).items ?? []) as Obj[];
  return {
    channelId: String(c.id),
    posts: videos.map((v) => {
      const sn = obj(v.snippet);
      const st = obj(v.statistics);
      const secs = seconds(obj(v.contentDetails).duration);
      // The API doesn't say what is a Short; three minutes or less is the rule YouTube uses.
      const short = secs !== null && secs <= 180;
      const id = String(v.id);
      const thumbs = obj(sn.thumbnails);
      return {
        externalId: id,
        url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        title: String(sn.title ?? "").slice(0, 2000),
        thumbnail: (obj(thumbs.high).url ?? obj(thumbs.medium).url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`) as string,
        format: short ? ("short" as const) : ("long" as const),
        publishedAt: Date.parse(String(sn.publishedAt)) || null,
        views: num(st.viewCount),
        likes: num(st.likeCount),
        comments: num(st.commentCount),
        shares: null,
        saves: null,
      };
    }),
  };
}
