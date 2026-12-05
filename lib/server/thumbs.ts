// Instagram and TikTok picture links expire within days, so the first time a
// post is seen its picture (and each creator's avatar) is copied to storage.
import { all, run } from "./db";
import { fileUrl, putFile } from "./storage";

const HOSTS = [/\.cdninstagram\.com$/, /\.fbcdn\.net$/, /tiktokcdn[\w-]*\.com$/, /\.ibyteimg\.com$/, /^i\d?\.ytimg\.com$/, /\.ggpht\.com$/, /\.googleusercontent\.com$/, /^pbs\.twimg\.com$/];

async function download(url: string): Promise<{ data: Buffer; type: string } | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !HOSTS.some((h) => h.test(u.hostname))) return null;
  const res = await fetch(u, { signal: AbortSignal.timeout(20000), redirect: "follow" }).catch(() => null);
  if (!res?.ok) return null;
  const type = res.headers.get("content-type")?.split(";")[0] ?? "";
  if (!/^image\/(jpeg|png|webp|heic)$/.test(type)) return null;
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 5 * 1024 * 1024) return null;
  return { data, type };
}
const triedAvatars = new Set<string>();
const ext = (type: string) => ({ "image/png": "png", "image/webp": "webp" })[type] ?? "jpg";

let running = false;
/** Keep pictures soon after a check, without waiting for the next job tick. */
export function keepPicturesSoon() {
  if (running) return;
  setTimeout(() => void keepPictures().catch(() => null), 500);
}

export async function keepPictures(limit = 20) {
  if (running) return 0;
  running = true;
  try {
    return await keep(limit);
  } finally {
    running = false;
  }
}

async function keep(limit: number) {
  let kept = 0;
  const posts = all<{ id: string; thumbnail_url: string }>(
    `SELECT id, thumbnail_url FROM posts WHERE thumb_key IS NULL AND thumbnail_url IS NOT NULL
     AND platform IN ('instagram', 'tiktok') AND first_seen_at > ? ORDER BY first_seen_at DESC LIMIT ?`,
    Date.now() - 3 * 864e5,
    limit,
  );
  for (const p of posts) {
    const img = await download(p.thumbnail_url);
    if (!img) {
      // Unreachable or not a picture: stop trying, the remote link still shows while it lasts.
      run("UPDATE posts SET thumb_key = '' WHERE id = ?", p.id);
      continue;
    }
    const key = `thumbs/${p.id.replace(/[^\w-]/g, "_")}.${ext(img.type)}`;
    await putFile(key, img.data, img.type);
    run("UPDATE posts SET thumb_key = ? WHERE id = ?", key, p.id);
    kept++;
  }
  const creators = all<{ id: string; avatar_url: string }>("SELECT id, avatar_url FROM creators WHERE avatar_url LIKE 'https://%' LIMIT 10");
  for (const c of creators) {
    if (triedAvatars.has(c.id)) continue;
    triedAvatars.add(c.id);
    const img = await download(c.avatar_url);
    if (!img) continue;
    const key = `avatars/${c.id}.${ext(img.type)}`;
    await putFile(key, img.data, img.type);
    run("UPDATE creators SET avatar_url = ? WHERE id = ?", fileUrl(key), c.id);
  }
  return kept;
}
