// TEMPLATE for another social data provider. Copy this file (for example to
// lib/server/providers/acme.ts), fill in the four functions, then add it to
// PROVIDERS in ./index.ts. Full guide: docs/providers.md.
//
// Rules: read only public data; return null for anything the API doesn't give
// (never guess); leave out reposts and replies; throw an Error with a plain
// message the owner can act on ("The key was rejected.") when a call fails.
import type { FetchedPost, FetchedProfile, ProviderAccount, SocialProvider } from "./types";

const BASE = "https://api.example.com"; // the provider's API

async function call(path: string, params: Record<string, string>, key: string) {
  const res = await fetch(`${BASE}/${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${key}` }, // or whatever the provider wants
    signal: AbortSignal.timeout(45000),
  });
  if (res.status === 401 || res.status === 403) throw Error("The key was rejected.");
  if (!res.ok) throw Error(`The provider failed (${res.status}).`);
  return (await res.json()) as Record<string, unknown>;
}

async function fetchPosts(a: ProviderAccount, key: string): Promise<{ posts: FetchedPost[]; channelId?: string | null }> {
  const handle = a.handle.replace(/^@/, "");
  const data = await call("posts", { platform: a.platform, user: handle }, key);
  const items = Array.isArray(data.items) ? data.items : [];
  return {
    posts: items.map((item) => {
      const m = item as Record<string, unknown>;
      return {
        externalId: String(m.id),
        url: String(m.url),
        title: String(m.caption ?? ""),
        thumbnail: typeof m.cover === "string" ? m.cover : null,
        format: a.platform === "x" ? "post" : "short", // "long" for regular YouTube videos
        publishedAt: typeof m.created === "number" ? m.created * 1000 : null,
        views: typeof m.views === "number" ? m.views : null,
        likes: typeof m.likes === "number" ? m.likes : null,
        comments: typeof m.comments === "number" ? m.comments : null,
        shares: null,
        saves: null,
      };
    }),
  };
}

async function fetchProfile(a: ProviderAccount, key: string): Promise<FetchedProfile> {
  const data = await call("profile", { platform: a.platform, user: a.handle.replace(/^@/, "") }, key);
  return {
    followers: typeof data.followers === "number" ? data.followers : null,
    name: typeof data.name === "string" ? data.name : null,
    avatar: typeof data.avatar === "string" ? data.avatar : null,
  };
}

async function check(key: string) {
  try {
    await call("account", {}, key); // an endpoint that costs nothing, if there is one
    return { ok: true, detail: "Key works." };
  } catch (e) {
    return { ok: false, detail: (e as Error).message };
  }
}

export const example: SocialProvider = {
  id: "example",
  name: "Example API",
  website: "https://example.com",
  keyEnv: "EXAMPLE_API_KEY",
  platforms: ["instagram", "tiktok", "youtube", "x"],
  pricing: "see example.com",
  fetchPosts,
  fetchProfile,
  check,
};
