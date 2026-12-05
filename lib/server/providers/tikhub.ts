// TikHub (https://tikhub.io): one API key for public posts and follower counts
// on Instagram, TikTok, YouTube and X. Each call costs about $0.001.
// Responses vary, so everything is read defensively and unknown stays null.
import type { Platform } from "@/lib/types";
import type { FetchedPost, FetchedProfile, ProviderAccount, SocialProvider } from "./types";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

export function metric(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const m = v
    .replaceAll(",", "")
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*([KMB])?(?:\s+(?:views?|likes?|subscribers?|followers?))?$/i);
  return m ? Math.round(Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2]?.toLowerCase() ?? ""] || 1)) : null;
}
function epoch(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v * (v < 1e12 ? 1000 : 1) : Date.parse(String(v));
  return Number.isFinite(n) && n > Date.UTC(2010, 0, 1) && n < Date.now() + 300000 ? n : null;
}
function relativeDate(v: unknown): number | null {
  const exact = epoch(v);
  if (exact) return exact;
  const m = String(v ?? "").match(/(\d+) (second|minute|hour|day|week|month|year)s? ago/i);
  if (!m) return null;
  const unit = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 }[
    m[2].toLowerCase() as "day"
  ];
  return Date.now() - Number(m[1]) * unit;
}
function https(v: unknown): string | null {
  const s = text(v);
  return /^https:\/\/[^\s"'<>]+$/.test(s) && s.length < 2000 ? s : null;
}
function lastImage(v: unknown): string | null {
  if (typeof v === "string") return https(v);
  for (const item of [...list(v)].reverse()) {
    const u = https(typeof item === "string" ? item : obj(item).url);
    if (u) return u;
  }
  return null;
}

async function call(path: string, params: Record<string, string>, key: string): Promise<Obj> {
  if (!key) throw Error("Add a TikHub API key in Settings to read social accounts.");
  let res: Response;
  try {
    res = await fetch(`https://api.tikhub.io/api/v1/${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw Error("TikHub could not be reached.");
  }
  if (!res.ok)
    throw Error(
      res.status === 401 || res.status === 403
        ? "TikHub rejected the API key."
        : res.status === 402
          ? "TikHub balance is empty."
          : res.status === 429
            ? "TikHub rate limit reached, will retry later."
            : `TikHub request failed (${res.status}).`,
    );
  const body = obj(await res.json());
  if (body.code && body.code !== 200 && body.code !== 0) throw Error("TikHub could not return this account.");
  const data = obj(body.data);
  return obj(data.data ?? data);
}

// --- Parsers ---

function parseInstagram(data: Obj, handle: string): FetchedPost[] {
  return list(data.items).flatMap((item) => {
    const m = obj(obj(item).media ?? item);
    const id = text(m.code) || text(m.shortcode);
    if (!/^[-\w]{5,40}$/.test(id) || (m.media_type !== 2 && m.product_type !== "clips")) return [];
    const owner = text(obj(m.user).username);
    if (owner && owner.toLowerCase() !== handle.toLowerCase()) return [];
    return [
      {
        externalId: id,
        url: `https://www.instagram.com/reel/${id}/`,
        title: text(obj(m.caption).text).slice(0, 2000),
        thumbnail: lastImage(obj(m.image_versions2).candidates) ?? https(m.thumbnail_url),
        format: "short" as const,
        publishedAt: epoch(m.taken_at ?? m.taken_at_timestamp),
        views: metric(m.play_count ?? m.view_count),
        likes: metric(m.like_count),
        comments: metric(m.comment_count),
        shares: metric(m.reshare_count ?? m.share_count),
        saves: metric(m.save_count),
      },
    ];
  });
}

function parseTikTok(data: Obj, handle: string): FetchedPost[] {
  return list(data.aweme_list).flatMap((item) => {
    const m = obj(item);
    const s = obj(m.statistics);
    const id = text(m.aweme_id);
    if (!/^\d{15,25}$/.test(id)) return [];
    const author = text(obj(m.author).unique_id);
    if (author && author.toLowerCase() !== handle.toLowerCase()) return [];
    const video = obj(m.video);
    return [
      {
        externalId: id,
        url: `https://www.tiktok.com/@${handle}/video/${id}`,
        title: text(m.desc).slice(0, 2000),
        thumbnail: lastImage(obj(video.origin_cover).url_list) ?? lastImage(obj(video.cover).url_list),
        format: "short" as const,
        publishedAt: epoch(m.create_time),
        views: metric(s.play_count),
        likes: metric(s.digg_count),
        comments: metric(s.comment_count),
        shares: metric(s.share_count),
        saves: metric(s.collect_count),
      },
    ];
  });
}

function parseYouTube(data: Obj, short: boolean): FetchedPost[] {
  const items = short ? (data.shorts ?? data.videos) : data.videos;
  return list(items).flatMap((item) => {
    const m = obj(item);
    const id = text(m.video_id);
    if (!/^[-\w]{11}$/.test(id)) return [];
    return [
      {
        externalId: id,
        url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        title: text(m.title).slice(0, 2000),
        thumbnail: https(m.thumbnail) ?? lastImage(m.thumbnails) ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        format: short ? ("short" as const) : ("long" as const),
        publishedAt: relativeDate(m.published_at ?? m.published_time),
        views: metric(m.view_count ?? m.number_of_views ?? m.view_count_text),
        likes: null,
        comments: null,
        shares: null,
        saves: null,
      },
    ];
  });
}

function parseX(data: Obj, handle: string): FetchedPost[] {
  return list(data.timeline).flatMap((item) => {
    const t = obj(item);
    const id = text(t.tweet_id);
    if (!/^\d{5,25}$/.test(id)) return [];
    if (t.retweeted_tweet || t.retweeted === true || t.reply_to) return [];
    if (text(obj(t.author).screen_name).toLowerCase() !== handle.toLowerCase()) return [];
    const media = obj(t.media);
    const photo = list(media.photo).map(obj)[0] ?? list(media.video).map(obj)[0];
    return [
      {
        externalId: id,
        url: `https://x.com/${handle}/status/${id}`,
        title: text(t.text).replace(/\s*https:\/\/t\.co\/\w+\s*$/, "").slice(0, 2000),
        thumbnail: photo ? https(photo.media_url_https) : null,
        format: "post" as const,
        publishedAt: epoch(t.created_at),
        views: metric(t.views),
        likes: metric(t.favorites),
        comments: metric(t.replies),
        shares: metric(t.retweets),
        saves: metric(t.bookmarks),
      },
    ];
  });
}

// --- Calls ---

async function youtubeChannelId(handle: string, url: string, known: string | null | undefined, key: string) {
  if (known) return known;
  if (/^UC[\w-]{22}$/.test(handle)) return handle;
  const r = await call("youtube/web_v2/get_channel_id", { channel_url: url }, key);
  const id = text(r.channel_id);
  if (!/^UC[\w-]{22}$/.test(id)) throw Error("YouTube channel could not be found.");
  return id;
}

async function youtubeShorts(channelId: string, key: string): Promise<Obj> {
  try {
    const d = await call("youtube/web/get_channel_short_videos", { channel_id: channelId }, key);
    if (!Array.isArray(d.videos)) throw Error("unreadable");
    return { shorts: d.videos.map((v) => ({ ...obj(v), view_count: obj(v).view_count ?? obj(v).number_of_views })) };
  } catch {
    return call("youtube/web_v2/get_channel_shorts", { channel_id: channelId, need_format: "true" }, key);
  }
}

/** An account's newest posts. Reposts and replies are left out. */
async function fetchPosts(a: ProviderAccount, key: string): Promise<{ posts: FetchedPost[]; channelId?: string | null }> {
  const handle = a.handle.replace(/^@/, "");
  if (a.platform === "instagram")
    return { posts: parseInstagram(await call("instagram/v2/fetch_user_reels", { username: handle }, key), handle) };
  if (a.platform === "tiktok")
    return {
      posts: parseTikTok(
        await call("tiktok/app/v3/fetch_user_post_videos", { unique_id: handle, count: "30", max_cursor: "0" }, key),
        handle,
      ),
    };
  if (a.platform === "x")
    return { posts: parseX(await call("twitter/web/fetch_user_post_tweet", { screen_name: handle }, key), handle) };
  const channelId = await youtubeChannelId(a.handle, a.url, a.channelId, key);
  const results = await Promise.allSettled([
    call("youtube/web_v2/get_channel_videos", { channel_id: channelId, language_code: "en-US", need_format: "true" }, key).then((d) =>
      parseYouTube(d, false),
    ),
    youtubeShorts(channelId, key).then((d) => parseYouTube(d, true)),
  ]);
  if (results.every((r) => r.status === "rejected")) throw (results[0] as PromiseRejectedResult).reason;
  return { channelId, posts: results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])) };
}

/** Follower count, plus a display name and picture when the call gives them. */
async function fetchProfile(a: ProviderAccount, key: string): Promise<FetchedProfile> {
  const handle = a.handle.replace(/^@/, "");
  if (a.platform === "instagram") {
    const d = await call("instagram/v2/fetch_user_info", { username: handle }, key).catch(() =>
      call("instagram/v1/fetch_user_info_by_username", { username: handle }, key),
    );
    const u = obj(d.user ?? d);
    return {
      followers: metric(u.follower_count) ?? metric(obj(u.edge_followed_by).count),
      name: text(u.full_name) || null,
      avatar: https(obj(u.hd_profile_pic_url_info).url) ?? https(u.profile_pic_url_hd) ?? https(u.profile_pic_url),
    };
  }
  if (a.platform === "tiktok") {
    const d = await call("tiktok/web/fetch_user_profile", { uniqueId: handle }, key);
    const info = obj(d.userInfo);
    const user = obj(info.user);
    const stats = obj(info.statsV2 ?? info.stats);
    return {
      followers: metric(stats.followerCount),
      name: text(user.nickname) || null,
      avatar: https(user.avatarMedium) ?? https(user.avatarLarger),
    };
  }
  if (a.platform === "x") {
    const d = await call("twitter/web/fetch_user_profile", { screen_name: handle }, key);
    return {
      followers: metric(d.sub_count ?? d.followers ?? d.followers_count ?? obj(d.legacy).followers_count),
      name: text(d.name) || null,
      avatar: https(text(d.avatar).replace(/_normal(\.\w+)$/, "_400x400$1")),
    };
  }
  const channelId = await youtubeChannelId(a.handle, a.url, a.channelId, key);
  const d = await call("youtube/web/get_channel_info", { channel_id: channelId }, key);
  const avatars = d.avatar ?? d.avatars ?? d.thumbnail ?? d.thumbnails;
  return {
    channelId,
    followers: metric(d.subscriber_count) ?? metric(text(d.subscriber_count).replace(/\s*subscribers?$/i, "")),
    name: text(d.title) || text(d.name) || null,
    avatar: lastImage(avatars) ?? https(obj(avatars).url),
  };
}

async function check(key: string) {
  try {
    const res = await fetch("https://api.tikhub.io/api/v1/tikhub/user/get_user_info", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
    if (res.status === 401 || res.status === 403) return { ok: false, detail: "The key was rejected.", fix: "Make a new key in the TikHub dashboard and save it again." };
    const body = (await res.json().catch(() => ({}))) as { user_data?: { balance?: number; free_credit?: number } };
    const balance = (body.user_data?.balance ?? 0) + (body.user_data?.free_credit ?? 0);
    return { ok: balance > 0, detail: `Key works. Balance $${balance.toFixed(2)}.`, fix: balance > 0 ? undefined : "Top up the TikHub balance; checks fail without credit." };
  } catch {
    return { ok: null, detail: "Couldn't reach TikHub to check." };
  }
}

export const tikhub: SocialProvider = {
  id: "tikhub",
  name: "TikHub",
  website: "https://tikhub.io",
  keyEnv: "TIKHUB_API_KEY",
  platforms: ["instagram", "tiktok", "youtube", "x"] satisfies Platform[],
  pricing: "about $0.001 a check",
  fetchPosts,
  fetchProfile,
  check,
};
