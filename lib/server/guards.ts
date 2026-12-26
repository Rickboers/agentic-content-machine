// Small checks that keep strangers and bad files out. No imports, so tests can load this file.

/** Only plain web links: no javascript:, data: or other schemes. */
export const isWebUrl = (u: string) => /^https?:\/\/[^\s]+$/i.test(u);
/** A page inside this app, like /videos/abc (never //other-site). */
export const isAppPath = (p: string) => /^\/(?![\/\\])[^\s]*$/.test(p);

/** Keys are made by the app only: letters, digits, dashes, dots and slashes. */
export function safeKey(key: string) {
  if (!/^[\w.\-/]+$/.test(key) || key.includes("..") || key.startsWith("/")) throw Error("Bad file key");
  return key;
}

export function fileName(name: string) {
  const clean = name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return (clean || "file").slice(-80);
}

// --- Sign-in attempts: 10 per 15 minutes per address, 50 in all ---
// (The address can be faked behind some proxies, so there's an overall cap too.)
const attempts = new Map<string, number[]>();
let all: number[] = [];
export function allowAttempt(ip: string, now = Date.now()) {
  all = all.filter((t) => now - t < 15 * 60 * 1000);
  if (all.length >= 50) return false;
  all.push(now);
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 10) return false;
  recent.push(now);
  attempts.set(ip, recent);
  return true;
}
