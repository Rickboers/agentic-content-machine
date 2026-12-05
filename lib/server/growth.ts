// Growth: your own accounts, checked once a day. Followers per day, every
// post with its numbers, and engagement against your own usual.
import type { Platform } from "@/lib/types";
import { engagementOf, median } from "@/lib/format";
import { parseProfile } from "@/lib/platforms";
import { addDays, calendarDay } from "@/lib/time";
import { all, get, newId, run, tx } from "./db";
import { readAccount, thumbOf, upsertPosts } from "./feed";
import { getSettings } from "./settings";
import { bad, notFound } from "./api";

const DAY = 864e5;

type AccountRow = {
  id: string; platform: Platform; handle: string; url: string; channel_id: string | null;
  created_at: number; checked_at: number | null; error: string | null;
};

export const listAccounts = () => all<AccountRow>("SELECT * FROM accounts ORDER BY created_at");

export function setAccount(platform: Platform, input: string) {
  const parsed = parseProfile(input, platform);
  if (!parsed || parsed.platform !== platform) throw bad(`That doesn't look like a ${platform} profile.`);
  const existing = get<AccountRow>("SELECT * FROM accounts WHERE platform = ?", platform);
  if (existing && existing.handle === parsed.handle) return existing.id;
  return tx(() => {
    if (existing) {
      run("DELETE FROM posts WHERE owner_id = ? AND source = 'own'", existing.id);
      run("DELETE FROM accounts WHERE id = ?", existing.id);
    }
    const id = newId();
    run("INSERT INTO accounts (id, platform, handle, url, created_at) VALUES (?, ?, ?, ?, ?)", id, platform, parsed.handle, parsed.url, Date.now());
    return id;
  });
}

export function removeAccount(platform: Platform) {
  const a = get<AccountRow>("SELECT * FROM accounts WHERE platform = ?", platform);
  if (!a) return;
  tx(() => {
    run("DELETE FROM posts WHERE owner_id = ? AND source = 'own'", a.id);
    run("DELETE FROM accounts WHERE id = ?", a.id);
  });
}

export async function checkAccount(id: string) {
  const a = get<AccountRow>("SELECT * FROM accounts WHERE id = ?", id);
  if (!a) throw notFound("Account not found");
  const { timezone } = getSettings();
  try {
    const r = await readAccount({ platform: a.platform, handle: a.handle, url: a.url, channelId: a.channel_id }, true);
    upsertPosts("own", a.id, a.platform, r.posts, !a.checked_at);
    if (r.profile?.followers != null)
      run(
        "INSERT INTO follower_days (account_id, day, followers) VALUES (?, ?, ?) ON CONFLICT(account_id, day) DO UPDATE SET followers = excluded.followers",
        a.id, calendarDay(Date.now(), timezone), r.profile.followers,
      );
    run("UPDATE accounts SET checked_at = ?, error = NULL, channel_id = COALESCE(?, channel_id) WHERE id = ?", Date.now(), r.channelId ?? null, a.id);
    void import("./thumbs").then((m) => m.keepPicturesSoon());
    return { followers: r.profile?.followers ?? null };
  } catch (e) {
    run("UPDATE accounts SET checked_at = ?, error = ? WHERE id = ?", Date.now(), e instanceof Error ? e.message : String(e), a.id);
    throw e;
  }
}

type PostRow = {
  id: string; owner_id: string; platform: Platform; url: string; title: string; thumbnail_url: string | null; thumb_key: string | null;
  format: "short" | "long" | "post"; published_at: number | null; views: number | null; likes: number | null;
  comments: number | null; shares: number | null; saves: number | null;
};

/** Followers for one account, one point a day, from the days that were checked. */
function followerSeries(accountId: string, fromDay: string) {
  return all<{ day: string; followers: number }>(
    "SELECT day, followers FROM follower_days WHERE account_id = ? AND day >= ? ORDER BY day",
    accountId, fromDay,
  );
}

function followersOn(accountId: string, day: string) {
  return (
    get<{ followers: number }>(
      "SELECT followers FROM follower_days WHERE account_id = ? AND day <= ? ORDER BY day DESC LIMIT 1",
      accountId, day,
    )?.followers ?? null
  );
}

export function growthSummary(rangeDays = 30) {
  const { timezone } = getSettings();
  const now = Date.now();
  const today = calendarDay(now, timezone);
  const from = addDays(today, -rangeDays);
  const accounts = listAccounts().map((a) => {
    const series = followerSeries(a.id, addDays(from, -1));
    const latest = get<{ day: string; followers: number }>(
      "SELECT day, followers FROM follower_days WHERE account_id = ? ORDER BY day DESC LIMIT 1",
      a.id,
    );
    const weekAgo = followersOn(a.id, addDays(today, -7));
    const startOf = followersOn(a.id, from);
    return {
      id: a.id, platform: a.platform, handle: a.handle, url: a.url, checkedAt: a.checked_at, error: a.error,
      followers: latest?.followers ?? null,
      week: latest && weekAgo != null ? latest.followers - weekAgo : null,
      range: latest && startOf != null ? latest.followers - startOf : null,
      series,
    };
  });

  const posts = all<PostRow>("SELECT * FROM posts WHERE source = 'own' ORDER BY published_at DESC");
  // What each platform and format usually gets, for marking stand-outs.
  const usual = new Map<string, number>();
  const groups = new Map<string, number[]>();
  for (const p of posts)
    if (p.views != null) groups.set(`${p.platform}:${p.format}`, [...(groups.get(`${p.platform}:${p.format}`) ?? []), p.views]);
  for (const [k, v] of groups) if (v.length >= 3) usual.set(k, median(v)!);

  const rows = posts.map((p) => {
    const base = usual.get(`${p.platform}:${p.format}`);
    return {
      id: p.id, platform: p.platform, url: p.url, title: p.title, thumbnail: thumbOf(p), format: p.format,
      publishedAt: p.published_at, views: p.views, likes: p.likes, comments: p.comments, shares: p.shares, saves: p.saves,
      engagement: engagementOf(p),
      times: base && p.views != null && p.views >= 2 * base ? p.views / base : null,
    };
  });

  const inWindow = (start: number, end: number) => rows.filter((p) => (p.publishedAt ?? 0) >= start && (p.publishedAt ?? 0) < end);
  const current = inWindow(now - rangeDays * DAY, now + 1);
  const previous = inWindow(now - 2 * rangeDays * DAY, now - rangeDays * DAY);
  const rate = (list: typeof rows) => {
    let views = 0, acts = 0;
    for (const p of list) if (p.engagement != null) { views += p.views!; acts += p.engagement * p.views!; }
    return views ? acts / views : null;
  };
  const sum = (list: typeof rows, k: "views" | "likes" | "comments" | "shares" | "saves") =>
    list.reduce((s, p) => s + (p[k] ?? 0), 0);

  // Total followers per day across accounts, carrying each account's last known count.
  const days: string[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) days.push(d);
  const total = days.map((day) => {
    let n = 0, known = false;
    for (const a of accounts) {
      const point = [...a.series].reverse().find((s) => s.day <= day);
      if (point) { n += point.followers; known = true; }
    }
    return { day, followers: known ? n : null };
  });

  return {
    rangeDays,
    accounts,
    total: {
      followers: accounts.reduce((s, a) => s + (a.followers ?? 0), 0),
      week: accounts.some((a) => a.week != null) ? accounts.reduce((s, a) => s + (a.week ?? 0), 0) : null,
      range: accounts.some((a) => a.range != null) ? accounts.reduce((s, a) => s + (a.range ?? 0), 0) : null,
      series: total,
    },
    period: {
      posts: current.length,
      views: sum(current, "views"),
      likes: sum(current, "likes"),
      comments: sum(current, "comments"),
      shares: sum(current, "shares"),
      saves: sum(current, "saves"),
      engagement: rate(current),
      previousEngagement: rate(previous),
      previousViews: sum(previous, "views"),
      byPlatform: (["instagram", "tiktok", "youtube", "x"] as Platform[])
        .map((platform) => {
          const list = current.filter((p) => p.platform === platform);
          return { platform, posts: list.length, views: sum(list, "views"), engagement: rate(list) };
        })
        .filter((p) => accounts.some((a) => a.platform === p.platform)),
    },
    posts: rows.slice(0, 200),
  };
}

/** Posts per day and format from your own accounts, busiest platform wins. */
export function ownPostsByDay(fromTs: number, dayOf: (ts: number) => string) {
  const rows = all<{ platform: string; format: string; published_at: number }>(
    "SELECT platform, format, published_at FROM posts WHERE source = 'own' AND published_at >= ? AND format IN ('short', 'long')",
    fromTs,
  );
  const counts = new Map<string, number>(); // day:format:platform
  for (const r of rows) {
    const k = `${dayOf(r.published_at)}:${r.format}:${r.platform}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out = new Map<string, { short: number; long: number }>();
  for (const [k, n] of counts) {
    const [day, format] = k.split(":");
    const cur = out.get(day) ?? { short: 0, long: 0 };
    cur[format as "short" | "long"] = Math.max(cur[format as "short" | "long"], n);
    out.set(day, cur);
  }
  return out;
}
