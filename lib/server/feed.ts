// Feed: creators you follow, their newest posts, and how each post does
// against that creator's usual. One check per creator every few hours.
import type { Creator, FeedPost, Platform } from "@/lib/types";
import { engagementOf, median } from "@/lib/format";
import { parseProfile } from "@/lib/platforms";
import { all, get, newId, run, tx } from "./db";
import { fetchPosts, fetchProfile, type FetchedPost } from "./tikhub";
import { hasYouTubeKey, ytPosts, ytProfile } from "./youtube";
import { secret } from "./settings";
import { bad, notFound } from "./api";

const DAY = 864e5;

export function canRead(platform: Platform) {
  return platform === "youtube" ? hasYouTubeKey() || !!secret("tikhub") : !!secret("tikhub");
}

/** Posts and profile for any account, through the free YouTube API when it can. */
export async function readAccount(a: { platform: Platform; handle: string; url: string; channelId?: string | null }, withProfile: boolean) {
  if (a.platform === "youtube" && hasYouTubeKey()) {
    const { channelId, posts } = await ytPosts(a.handle, a.channelId);
    const profile = withProfile ? await ytProfile(a.handle, channelId) : null;
    return { channelId, posts, profile };
  }
  const { posts, channelId } = (await fetchPosts(a)) as { posts: FetchedPost[]; channelId?: string };
  const profile = withProfile ? await fetchProfile({ ...a, channelId: channelId ?? a.channelId }) : null;
  return { channelId: channelId ?? (profile as { channelId?: string } | null)?.channelId ?? a.channelId ?? null, posts, profile };
}

/**
 * Save posts. A post the source gives no date for (YouTube Shorts through
 * TikHub) is dated when first seen, but only after the first check: on the
 * first check those posts are old, so their date stays unknown.
 */
export function upsertPosts(source: "feed" | "own", ownerId: string, platform: Platform, posts: FetchedPost[], firstCheck: boolean) {
  const now = Date.now();
  let added = 0;
  tx(() => {
    for (const p of posts) {
      const id = `${source}:${platform}:${p.externalId}`;
      const existing = get<{ id: string; thumbnail_url: string | null }>("SELECT id, thumbnail_url FROM posts WHERE id = ?", id);
      if (existing) {
        run(
          `UPDATE posts SET title = ?, views = COALESCE(?, views), likes = COALESCE(?, likes), comments = COALESCE(?, comments),
           shares = COALESCE(?, shares), saves = COALESCE(?, saves), published_at = COALESCE(published_at, ?),
           thumbnail_url = CASE WHEN thumb_key IS NULL THEN COALESCE(?, thumbnail_url) ELSE thumbnail_url END, updated_at = ? WHERE id = ?`,
          p.title, p.views, p.likes, p.comments, p.shares, p.saves, p.publishedAt, p.thumbnail, now, id,
        );
      } else {
        added++;
        run(
          `INSERT INTO posts (id, source, owner_id, platform, external_id, url, title, thumbnail_url, format, published_at,
           views, likes, comments, shares, saves, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, source, ownerId, platform, p.externalId, p.url, p.title, p.thumbnail, p.format,
          p.publishedAt ?? (firstCheck ? null : now), p.views, p.likes, p.comments, p.shares, p.saves, now, now,
        );
      }
    }
  });
  return added;
}

// --- Creators ---

type CreatorRow = {
  id: string; platform: Platform; handle: string; url: string; channel_id: string | null; name: string | null;
  avatar_url: string | null; checked_at: number | null; error: string | null; posts?: number;
};

export function listCreators(): Creator[] {
  return all<CreatorRow>(
    `SELECT c.*, (SELECT COUNT(*) FROM posts p WHERE p.owner_id = c.id) AS posts FROM creators c ORDER BY c.created_at`,
  ).map((c) => ({
    id: c.id, platform: c.platform, handle: c.handle, url: c.url, name: c.name, avatar: c.avatar_url,
    checkedAt: c.checked_at, error: c.error, posts: c.posts ?? 0,
  }));
}

export function addCreator(input: string, platform?: Platform) {
  const parsed = parseProfile(input, platform);
  if (!parsed) throw bad("Paste a profile link from Instagram, TikTok, YouTube or X, or pick a platform for a @handle.");
  const existing = get<{ id: string }>("SELECT id FROM creators WHERE platform = ? AND handle = ?", parsed.platform, parsed.handle);
  if (existing) return { id: existing.id, existed: true };
  const id = newId();
  run("INSERT INTO creators (id, platform, handle, url, created_at) VALUES (?, ?, ?, ?, ?)", id, parsed.platform, parsed.handle, parsed.url, Date.now());
  return { id, existed: false };
}

export function removeCreator(id: string) {
  tx(() => {
    run("DELETE FROM posts WHERE owner_id = ? AND source = 'feed'", id);
    run("DELETE FROM creators WHERE id = ?", id);
  });
}

export async function refreshCreator(id: string) {
  const c = get<CreatorRow>("SELECT * FROM creators WHERE id = ?", id);
  if (!c) throw notFound("Creator not found");
  try {
    const r = await readAccount({ platform: c.platform, handle: c.handle, url: c.url, channelId: c.channel_id }, !c.avatar_url);
    const added = upsertPosts("feed", c.id, c.platform, r.posts, !c.checked_at);
    run(
      `UPDATE creators SET checked_at = ?, error = NULL, channel_id = COALESCE(?, channel_id),
       name = COALESCE(?, name), avatar_url = COALESCE(?, avatar_url) WHERE id = ?`,
      Date.now(), r.channelId ?? null, r.profile?.name ?? null, r.profile?.avatar ?? null, c.id,
    );
    // Instagram and TikTok pictures expire (and Instagram blocks showing them
    // from other sites), so copies are kept right away.
    void import("./thumbs").then((m) => m.keepPicturesSoon());
    return { added };
  } catch (e) {
    run("UPDATE creators SET checked_at = ?, error = ? WHERE id = ?", Date.now(), e instanceof Error ? e.message : String(e), c.id);
    throw e;
  }
}

// --- How a post stands against its creator's usual ---

const AGE_BUCKETS = [1, 2, 4, 7];
const AGE_SHARE = [0.3, 0.5, 0.7, 0.85];

type PostRow = {
  id: string; owner_id: string; platform: Platform; url: string; title: string; thumbnail_url: string | null; thumb_key: string | null;
  format: "short" | "long" | "post"; published_at: number | null; views: number | null; likes: number | null; comments: number | null;
  shares: number | null; saves: number | null; alerted_at: number | null;
};

/** Each creator's usual views per format: the median of settled posts (7+ days old). */
function baselines(rows: PostRow[], now: number) {
  const groups = new Map<string, PostRow[]>();
  for (const r of rows) {
    if (r.views == null) continue;
    const k = `${r.owner_id}:${r.format}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const usual = new Map<string, number>();
  for (const [k, own] of groups) {
    const settled = own.filter((r) => r.published_at && now - r.published_at >= 7 * DAY);
    const pool = settled.length >= 3 ? settled : own;
    if (pool.length >= 3) usual.set(k, median(pool.map((r) => r.views!))!);
  }
  return usual;
}

export function standing(r: PostRow, usual: Map<string, number>, now: number) {
  const base = usual.get(`${r.owner_id}:${r.format}`);
  if (!base || r.views == null || !r.published_at) return { ratio: null, tooEarly: false };
  const ageDays = (now - r.published_at) / DAY;
  if (ageDays < 0.5) return { ratio: null, tooEarly: true };
  const i = AGE_BUCKETS.findIndex((max) => ageDays < max);
  const share = i < 0 ? 1 : AGE_SHARE[i];
  return { ratio: r.views / (base * share), tooEarly: false };
}

/**
 * Every feed post with its creator's usual, computed once and reused until a
 * post or creator changes. Feed, Home and the agent tools all read this.
 */
let snapshot: { key: string; at: number; rows: PostRow[]; usual: Map<string, number>; creators: Map<string, CreatorRow> } | null = null;
function feedSnapshot(now: number) {
  const mark = get<{ n: number; u: number | null; c: number; cu: number | null }>(
    "SELECT (SELECT COUNT(*) FROM posts WHERE source = 'feed') AS n, (SELECT MAX(updated_at) FROM posts WHERE source = 'feed') AS u, (SELECT COUNT(*) FROM creators) AS c, (SELECT MAX(COALESCE(checked_at, created_at)) FROM creators) AS cu",
  )!;
  const key = `${mark.n}:${mark.u}:${mark.c}:${mark.cu}`;
  // Ages change with time, so the usual is recomputed at least every 10 minutes.
  if (!snapshot || snapshot.key !== key || now - snapshot.at > 600_000) {
    const rows = all<PostRow>("SELECT * FROM posts WHERE source = 'feed'");
    snapshot = { key, at: now, rows, usual: baselines(rows, now), creators: new Map(all<CreatorRow>("SELECT * FROM creators").map((c) => [c.id, c])) };
  }
  return snapshot;
}

export const thumbOf = (r: { thumb_key: string | null; thumbnail_url: string | null }) =>
  r.thumb_key ? `/api/files/${r.thumb_key}` : r.thumbnail_url;

export type FeedQuery = {
  days?: number; // 0 = all time
  platform?: Platform | "all";
  sort?: "latest" | "views" | "ratio" | "engagement";
  q?: string;
  creatorId?: string;
  limit?: number;
};

export function feedPosts(query: FeedQuery = {}): FeedPost[] {
  const now = Date.now();
  const { rows, usual, creators } = feedSnapshot(now);
  const days = query.days ?? 30;
  const q = query.q?.trim().toLowerCase();
  let out = rows
    .filter((r) => creators.has(r.owner_id))
    .filter((r) => !days || (r.published_at ?? 0) >= now - days * DAY)
    .filter((r) => !query.platform || query.platform === "all" || r.platform === query.platform)
    .filter((r) => !query.creatorId || r.owner_id === query.creatorId)
    .filter((r) => !q || r.title.toLowerCase().includes(q) || creators.get(r.owner_id)!.handle.toLowerCase().includes(q))
    .map((r): FeedPost => {
      const c = creators.get(r.owner_id)!;
      const s = standing(r, usual, now);
      return {
        id: r.id, platform: r.platform, url: r.url, title: r.title, thumbnail: thumbOf(r), format: r.format,
        publishedAt: r.published_at, views: r.views, likes: r.likes, comments: r.comments, shares: r.shares, saves: r.saves,
        engagement: engagementOf(r), ratio: s.ratio, tooEarly: s.tooEarly,
        creator: { id: c.id, handle: c.handle, name: c.name, avatar: c.avatar_url },
      };
    });
  const sort = query.sort ?? "latest";
  const key: Record<string, (p: FeedPost) => number> = {
    latest: (p) => p.publishedAt ?? 0,
    views: (p) => p.views ?? -1,
    ratio: (p) => p.ratio ?? -1,
    engagement: (p) => ((p.views ?? 0) >= 1000 ? (p.engagement ?? -1) : -1),
  };
  out.sort((a, b) => key[sort](b) - key[sort](a));
  if (query.limit) out = out.slice(0, query.limit);
  return out;
}

/** New stand-out posts since the last alert: at least 3x their creator's usual. */
export function newOutliers() {
  const now = Date.now();
  const rows = all<PostRow>("SELECT * FROM posts WHERE source = 'feed'");
  const usual = baselines(rows, now);
  const found = rows.filter((r) => {
    if (r.alerted_at || !r.published_at || now - r.published_at > 7 * DAY) return false;
    const s = standing(r, usual, now);
    return (s.ratio ?? 0) >= 3 && (r.views ?? 0) >= 1000;
  });
  for (const r of found) run("UPDATE posts SET alerted_at = ? WHERE id = ?", now, r.id);
  const creators = new Map(all<CreatorRow>("SELECT * FROM creators").map((c) => [c.id, c]));
  return found.map((r) => ({ ...r, ratio: standing(r, usual, now).ratio!, handle: creators.get(r.owner_id)?.handle ?? "" }));
}

export function getFeedPost(id: string) {
  const r = get<PostRow & { source: string }>("SELECT * FROM posts WHERE id = ?", id);
  if (!r) throw notFound("Post not found");
  const c = get<CreatorRow>("SELECT * FROM creators WHERE id = ?", r.owner_id) ?? get<CreatorRow>("SELECT * FROM accounts WHERE id = ?", r.owner_id);
  return { ...r, handle: c?.handle ?? "", creatorName: c?.name ?? null };
}
