// Small display helpers shared by pages and the server.

export function compact(n: number | null | undefined) {
  if (n == null) return "–";
  if (n < 1000) return String(n);
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, unit] of units) {
    if (n >= size) {
      const v = n / size;
      return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")}${unit}`;
    }
  }
  return String(n);
}

export const percent = (r: number | null | undefined, digits = 1) =>
  r == null ? "–" : `${(r * 100).toFixed(digits)}%`;

export const signed = (n: number) => (n > 0 ? `+${n.toLocaleString("en")}` : n.toLocaleString("en"));

/** How long ago or how long in a stage: 12m, 5h, 3d. */
export function age(t: number, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - t) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 60) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

export function relative(t: number | null | undefined, now = Date.now()) {
  if (!t) return "never";
  const a = age(t, now);
  return a === "now" ? "just now" : `${a} ago`;
}

export function duration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "–";
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function bytes(n: number | null | undefined) {
  if (n == null) return "–";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

/** Engagement: likes, comments, shares and saves per view. Unknown stays unknown. */
export function engagementOf(p: {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}) {
  if (!p.views || p.likes == null || p.comments == null) return null;
  return (p.likes + p.comments + (p.shares ?? 0) + (p.saves ?? 0)) / p.views;
}

/** Words and spoken length of a script, at an average talking pace. */
export function scriptStats(text: string, wordsPerMinute = 160) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const seconds = (words / wordsPerMinute) * 60;
  const firstLine = text.trim().split(/\n+/)[0] ?? "";
  const hook = firstLine.split(/(?<=[.!?])\s/)[0] ?? "";
  return { words, seconds, hook };
}

export const median = (values: number[]) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
