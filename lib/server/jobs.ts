// Background work, in the same process as the app. Every minute it checks
// what's due; what ran last is kept in the database, so restarts are safe.
// Set ACM_DISABLE_JOBS=1 to switch it off (for example in tests).
import { calendarDay, minuteOfDay, postDay } from "@/lib/time";
import { compact } from "@/lib/format";
import { all, get, run } from "./db";
import { getSettings } from "./settings";
import { dataReady } from "./providers";

const g = globalThis as unknown as { __acmJobs?: NodeJS.Timeout; __acmTicking?: boolean };

export function ensureJobs() {
  if (g.__acmJobs || process.env.ACM_DISABLE_JOBS === "1") return;
  g.__acmJobs = setInterval(() => void tick(), 60_000);
  g.__acmJobs.unref?.();
  setTimeout(() => void tick(), 5_000).unref?.();
}

const lastKey = (name: string) => get<{ last_key: string | null }>("SELECT last_key FROM jobs WHERE name = ?", name)?.last_key ?? null;
function mark(name: string, key: string | null, error?: unknown) {
  run(
    `INSERT INTO jobs (name, last_run_at, last_key, last_error) VALUES (?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET last_run_at = excluded.last_run_at, last_key = COALESCE(excluded.last_key, jobs.last_key), last_error = excluded.last_error`,
    name, Date.now(), key, error ? (error instanceof Error ? error.message : String(error)) : null,
  );
}

async function step(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    console.warn(`[acm] job ${name} failed:`, e instanceof Error ? e.message : e);
    mark(name, null, e);
  }
}

export async function tick(now = Date.now()) {
  if (g.__acmTicking) return;
  g.__acmTicking = true;
  try {
    await step("feed", () => feedJob(now));
    await step("growth", () => growthJob(now));
    await step("pictures", async () => (await import("./thumbs")).keepPictures());
    await step("checkins", () => checkinJob(now));
    await step("stuck", () => stuckJob(now));
    await step("cleanup", () => cleanupJob(now));
    await step("update", () => updateJob(now));
  } finally {
    g.__acmTicking = false;
  }
}

async function feedJob(now: number) {
  const s = getSettings();
  if (!dataReady()) return;
  const due = all<{ id: string; platform: string }>(
    "SELECT id, platform FROM creators WHERE checked_at IS NULL OR checked_at < ? ORDER BY checked_at IS NOT NULL, checked_at LIMIT 4",
    now - s.feedRefreshHours * 3600e3,
  );
  if (!due.length) return;
  const { refreshCreator, canRead, newOutliers } = await import("./feed");
  for (const c of due) {
    if (!canRead(c.platform as never)) continue;
    await refreshCreator(c.id).catch((e) => console.warn("[acm] feed check failed:", e instanceof Error ? e.message : e));
  }
  const outliers = newOutliers();
  if (outliers.length) {
    const { notify } = await import("./notify");
    const best = outliers.sort((a, b) => b.ratio - a.ratio)[0];
    await notify(
      "outliers",
      outliers.length === 1 ? `@${best.handle.replace(/^@/, "")} has a post at ${best.ratio.toFixed(1)}× their usual` : `${outliers.length} posts are taking off in your Feed`,
      `${compact(best.views)} views: ${best.title.replace(/\s+/g, " ").slice(0, 120)}`,
      "/feed?sort=ratio",
    );
  }
  mark("feed", null);
}

async function growthJob(now: number) {
  const s = getSettings();
  const today = calendarDay(now, s.timezone);
  if (minuteOfDay(now, s.timezone) < s.growthHour * 60 && lastKey("growth") !== null) return;
  const accounts = all<{ id: string; checked_at: number | null }>("SELECT id, checked_at FROM accounts");
  const due = accounts.filter((a) => !a.checked_at || calendarDay(a.checked_at, s.timezone) !== today);
  if (!due.length) return;
  const { checkAccount } = await import("./growth");
  for (const a of due) await checkAccount(a.id).catch((e) => console.warn("[acm] growth check failed:", e instanceof Error ? e.message : e));
  if (lastKey("growth") === today) return;
  mark("growth", today);
  // One summary a day, once there is a day before to compare with.
  const rows = all<{ followers: number; prev: number | null }>(
    `SELECT f.followers, (SELECT p.followers FROM follower_days p WHERE p.account_id = f.account_id AND p.day < f.day ORDER BY p.day DESC LIMIT 1) AS prev
     FROM follower_days f WHERE f.day = ?`,
    today,
  );
  if (!rows.length) return;
  const total = rows.reduce((n, r) => n + r.followers, 0);
  const known = rows.filter((r) => r.prev != null);
  const { notify } = await import("./notify");
  if (!known.length) return notify("growth", `Growth tracking is on: ${total.toLocaleString("en")} followers`, null, "/growth");
  const gained = known.reduce((n, r) => n + r.followers - r.prev!, 0);
  await notify("growth", `${gained >= 0 ? "+" : ""}${gained.toLocaleString("en")} followers since yesterday`, `${total.toLocaleString("en")} in total`, "/growth");
}

async function checkinJob(now: number) {
  const s = getSettings();
  if (!s.goals.shortsPerDay && !s.goals.longPerWeek) return;
  const minute = minuteOfDay(now, s.timezone);
  const day = postDay(now, s.timezone, s.dayStartHour);
  for (const time of s.checkins) {
    const m = time.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) continue;
    const at = +m[1] * 60 + +m[2];
    const name = `checkin ${time}`;
    // Only within two hours of the time, so a restart doesn't send a stale one.
    if (minute < at || minute > at + 120 || lastKey(name) === day) continue;
    mark(name, day);
    const { postingStatus } = await import("./posting");
    const status = postingStatus(now);
    if (status.onTrack) continue;
    const { notify } = await import("./notify");
    const left = Math.max(0, status.today.goal - status.today.shorts);
    const longLeft = Math.max(0, status.week.longGoal - status.week.long);
    const parts = [left ? `${left} short${left > 1 ? "s" : ""} to go today` : "", longLeft ? `${longLeft} long video${longLeft > 1 ? "s" : ""} left this week` : ""].filter(Boolean);
    await notify(
      "checkins",
      parts.length ? `Check-in: ${parts.join(", ")}` : "Check-in: you're close",
      `${status.today.shorts} of ${status.today.goal} posted today${status.streak ? `, ${status.streak}-day streak` : ""}.`,
      "/videos",
    );
  }
}

async function stuckJob(now: number) {
  const s = getSettings();
  const today = calendarDay(now, s.timezone);
  if (minuteOfDay(now, s.timezone) < 10 * 60 || lastKey("stuck") === today) return;
  mark("stuck", today);
  const { stuckVideos } = await import("./videos");
  const stuck = stuckVideos(now);
  if (!stuck.length) return;
  const { notify } = await import("./notify");
  await notify(
    "stuck",
    stuck.length === 1 ? `"${stuck[0].title.slice(0, 60)}" has waited a week` : `${stuck.length} videos haven't moved in a week`,
    "Move them on, or archive what you won't make.",
    stuck.length === 1 ? `/videos/${stuck[0].id}` : "/videos",
  );
}

async function cleanupJob(now: number) {
  const key = `${calendarDay(now, "UTC")}-${Math.floor(new Date(now).getUTCHours() / 6)}`;
  if (lastKey("cleanup") === key) return;
  mark("cleanup", key);
  const { pruneEditVersions } = await import("./videos");
  const { pruneSessions } = await import("./auth");
  const { deleteFile } = await import("./storage");
  await pruneEditVersions();
  pruneSessions();
  // Uploads that were started but never finished.
  for (const u of all<{ token: string; file_key: string }>("SELECT token, file_key FROM uploads WHERE used_at IS NULL AND expires_at < ?", now)) {
    await deleteFile(u.file_key);
    run("DELETE FROM uploads WHERE token = ?", u.token);
  }
  run("DELETE FROM uploads WHERE used_at IS NOT NULL AND used_at < ?", now - 30 * 864e5);
  // Feed posts older than half a year no longer say much about what works now.
  const old = all<{ id: string; thumb_key: string | null }>("SELECT id, thumb_key FROM posts WHERE source = 'feed' AND published_at < ?", now - 180 * 864e5);
  for (const p of old) {
    if (p.thumb_key) await deleteFile(p.thumb_key);
    run("DELETE FROM posts WHERE id = ?", p.id);
  }
}

async function updateJob(now: number) {
  const day = calendarDay(now, "UTC");
  if (lastKey("update") === day) return;
  mark("update", day);
  const { checkForUpdate } = await import("./update");
  const s = await checkForUpdate(true);
  if (!s.available || !s.latest) return;
  const { internal } = await import("./settings");
  if (internal.get<string>("update.notified") === s.latest) return;
  internal.set("update.notified", s.latest);
  const { notify } = await import("./notify");
  await notify("system", `Content Machine ${s.latest} is out`, `You have ${s.current}. Update in Settings.`, "/settings#updates");
}

export function jobStatus() {
  return all<{ name: string; last_run_at: number | null; last_error: string | null }>("SELECT name, last_run_at, last_error FROM jobs ORDER BY name");
}
