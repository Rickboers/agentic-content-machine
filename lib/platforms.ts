import type { Platform } from "./types";

/** Turn a pasted profile link or @handle into a platform and handle. */
export function parseProfile(input: string, fallback?: Platform): { platform: Platform; handle: string; url: string } | null {
  const raw = input.trim();
  if (!raw) return null;
  let url: URL | null = null;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!url.hostname.includes(".")) url = null;
  } catch {
    url = null;
  }
  if (url) {
    const host = url.hostname.replace(/^(www|m|mobile)\./, "");
    const seg = url.pathname.split("/").filter(Boolean);
    if (host === "instagram.com" && seg[0] && /^[\w.]{1,30}$/.test(seg[0]))
      return make("instagram", seg[0]);
    if (host === "tiktok.com" && seg[0]?.startsWith("@")) return make("tiktok", seg[0].slice(1));
    if (host === "x.com" || host === "twitter.com") {
      if (seg[0] && /^\w{1,15}$/.test(seg[0])) return make("x", seg[0]);
    }
    if (host === "youtube.com") {
      if (seg[0]?.startsWith("@")) return make("youtube", seg[0]);
      if (seg[0] === "channel" && seg[1]) return make("youtube", seg[1]);
      if ((seg[0] === "c" || seg[0] === "user") && seg[1]) return { platform: "youtube", handle: seg[1], url: url.toString() };
    }
    return null;
  }
  const handle = raw.replace(/^@/, "");
  if (!fallback || !/^[\w.\-]{1,40}$/.test(handle)) return null;
  return make(fallback, fallback === "youtube" && !/^UC[\w-]{22}$/.test(handle) ? `@${handle}` : handle);
}

function make(platform: Platform, handle: string) {
  const h = handle.replace(/\/$/, "");
  const url =
    platform === "instagram"
      ? `https://www.instagram.com/${h}/`
      : platform === "tiktok"
        ? `https://www.tiktok.com/@${h}`
        : platform === "x"
          ? `https://x.com/${h}`
          : /^UC[\w-]{22}$/.test(h)
            ? `https://www.youtube.com/channel/${h}`
            : `https://www.youtube.com/${h.startsWith("@") ? h : `@${h}`}`;
  return { platform, handle: platform === "youtube" ? h : h.toLowerCase(), url };
}

export const displayHandle = (platform: Platform, handle: string) =>
  platform === "youtube" ? (handle.startsWith("@") ? handle : handle.slice(0, 12)) : `@${handle}`;
