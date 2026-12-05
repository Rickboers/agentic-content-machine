// How much went out against the goal. A video counts when you mark it posted,
// or when Growth sees it on one of your accounts, whichever says more (the
// same video on three platforms is still one video).
import type { PostingDay, PostingStatus } from "@/lib/types";
import { addDays, mondayOf, postDay, postDayStart } from "@/lib/time";
import { all } from "./db";
import { ownPostsByDay } from "./growth";
import { getSettings, internal } from "./settings";

const DAY = 864e5;

export function postingStatus(now = Date.now()): PostingStatus {
  const s = getSettings();
  const dayOf = (ts: number) => postDay(ts, s.timezone, s.dayStartHour);
  const today = dayOf(now);
  const monday = mondayOf(today);
  const from = postDayStart(addDays(monday, -60), s.timezone, s.dayStartHour);

  const counts = new Map<string, { short: number; long: number }>();
  for (const v of all<{ format: string; posted_at: number }>(
    "SELECT format, posted_at FROM videos WHERE posted_at IS NOT NULL AND posted_at >= ?",
    from,
  )) {
    const d = dayOf(v.posted_at);
    const c = counts.get(d) ?? { short: 0, long: 0 };
    c[v.format === "long" ? "long" : "short"]++;
    counts.set(d, c);
  }
  for (const [d, own] of ownPostsByDay(from, dayOf)) {
    const c = counts.get(d) ?? { short: 0, long: 0 };
    counts.set(d, { short: Math.max(c.short, own.short), long: Math.max(c.long, own.long) });
  }
  const at = (d: string) => counts.get(d) ?? { short: 0, long: 0 };
  // Days before the app was set up aren't missed days, they just weren't tracked.
  const installed = internal.get<number>("installedAt");
  const firstDay = installed ? dayOf(installed) : today;
  const goal = s.goals.shortsPerDay;

  const days: PostingDay[] = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    const c = at(day);
    const untracked = day > today || !goal || (day < firstDay && c.short < goal);
    return { day, shorts: c.short, long: c.long, hit: untracked ? null : day === today && c.short < goal ? null : c.short >= goal };
  });
  const weekShorts = days.reduce((n, d) => n + Math.min(d.shorts, goal || d.shorts), 0);
  const weekLong = days.reduce((n, d) => n + d.long, 0);

  // Long videos are on pace when the week has as many as its share of days so far.
  const dayIndex = days.findIndex((d) => d.day === today);
  const longPace = Math.floor((s.goals.longPerWeek * (dayIndex + 1)) / 7);
  const shortsDone = !goal || at(today).short >= goal;
  const onTrack = shortsDone && weekLong >= longPace;

  let streak = 0;
  if (goal) {
    let d = at(today).short >= goal ? today : addDays(today, -1);
    while (at(d).short >= goal && streak < 365) {
      streak++;
      d = addDays(d, -1);
    }
  }

  return {
    today: {
      day: today,
      shorts: at(today).short,
      long: at(today).long,
      goal,
      resetsAt: postDayStart(addDays(today, 1), s.timezone, s.dayStartHour),
    },
    week: { start: monday, long: weekLong, longGoal: s.goals.longPerWeek, shorts: weekShorts, shortsGoal: goal * 7, days },
    onTrack,
    streak,
  };
}

export const hoursLeftToday = (status: PostingStatus, now = Date.now()) => Math.max(0, (status.today.resetsAt - now) / (DAY / 24));
