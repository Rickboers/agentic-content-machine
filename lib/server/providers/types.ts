// The contract every social data provider fills in. Feed and Growth only talk
// to this, so a different API can replace TikHub without touching the app.
// See docs/providers.md.
import type { Platform } from "@/lib/types";

/** A public account to read: a creator you follow, or one of your own. */
export type ProviderAccount = {
  platform: Platform;
  /** "someone" for Instagram/TikTok/X; "@channel" or a UC… id for YouTube. */
  handle: string;
  url: string;
  /** A provider-specific id remembered from an earlier read (YouTube channel id). */
  channelId?: string | null;
};

/** One post. Anything the provider doesn't give is null, never guessed. */
export type FetchedPost = {
  /** The platform's own id for the post (shortcode, video id, tweet id). */
  externalId: string;
  url: string;
  title: string;
  /** A public https picture. Instagram and TikTok ones are copied right away, since they expire. */
  thumbnail: string | null;
  format: "short" | "long" | "post";
  /** Milliseconds since 1970. Null when the provider can't tell. */
  publishedAt: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type FetchedProfile = {
  followers: number | null;
  name: string | null;
  avatar: string | null;
  channelId?: string | null;
};

export type SocialProvider = {
  /** Short id, used in DATA_PROVIDER and in Settings. */
  id: string;
  name: string;
  website: string;
  /** Environment variable that holds the key, e.g. TIKHUB_API_KEY. */
  keyEnv: string;
  /** Platforms it can read. Others are hidden or show an error. */
  platforms: Platform[];
  /** Shown in Settings, e.g. "about $0.001 a check". */
  pricing: string;
  /** The account's newest posts (about one page; reposts and replies left out). */
  fetchPosts(account: ProviderAccount, key: string): Promise<{ posts: FetchedPost[]; channelId?: string | null }>;
  /** Follower count, display name and picture. */
  fetchProfile(account: ProviderAccount, key: string): Promise<FetchedProfile>;
  /** Is the key good? Should read no posts, so it costs nothing. */
  check(key: string): Promise<{ ok: boolean | null; detail: string; fix?: string }>;
};
