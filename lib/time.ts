// Days in the owner's time zone. A posting day starts at `startHour`, so a
// video posted at 1am still counts for the evening before.

const HOUR = 3600000;
const DAY = 24 * HOUR;

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(ts: number, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute };
}

/** Calendar date (YYYY-MM-DD) of a moment in a zone. */
export function calendarDay(ts: number, tz: string) {
  const p = parts(ts, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}
/** Hour and minute of a moment in a zone, as minutes since midnight. */
export function minuteOfDay(ts: number, tz: string) {
  const p = parts(ts, tz);
  return p.h * 60 + p.min;
}

/** The posting day a moment belongs to. */
export function postDay(ts: number, tz: string, startHour: number) {
  return calendarDay(ts - startHour * HOUR, tz);
}

export function addDays(day: string, n: number) {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) + n * DAY;
  return new Date(t).toISOString().slice(0, 10);
}
/** Monday of the week a day is in. */
export function mondayOf(day: string) {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

/** The moment a local wall-clock time happens in a zone. */
export function zonedTime(day: string, hour: number, tz: string, minute = 0) {
  const guess = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), hour, minute);
  // Correct twice for the zone's offset (handles DST edges well enough).
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const p = parts(t, tz);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    t += guess - shown;
  }
  return t;
}

/** When a posting day starts, as a moment. */
export function postDayStart(day: string, tz: string, startHour: number) {
  return zonedTime(day, startHour, tz);
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
