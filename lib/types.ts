// Types shared by the server, the pages and the agent tools.

export const STAGES = [
  { id: "idea", name: "Ideas", verb: "Idea", color: "var(--stage-idea)" },
  { id: "script", name: "Script", verb: "Scripting", color: "var(--stage-script)" },
  { id: "film", name: "Film", verb: "Filming", color: "var(--stage-film)" },
  { id: "edit", name: "Edit", verb: "Editing", color: "var(--stage-edit)" },
  { id: "post", name: "Post", verb: "Posting", color: "var(--stage-post)" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
export const STAGE_IDS = STAGES.map((s) => s.id) as Stage[];
export const stageInfo = (id: Stage) => STAGES.find((s) => s.id === id)!;

export type Format = "short" | "long";
export type Platform = "instagram" | "tiktok" | "youtube" | "x";
export const PLATFORMS: { id: Platform; name: string }[] = [
  { id: "instagram", name: "Instagram" },
  { id: "tiktok", name: "TikTok" },
  { id: "youtube", name: "YouTube" },
  { id: "x", name: "X" },
];

/** Where a finished video goes, and the text each place needs. */
export const POST_TARGETS: Record<Format, { id: string; name: string; platform: Platform; fields: { id: string; name: string; long?: boolean }[] }[]> = {
  short: [
    { id: "instagram", name: "Instagram Reels", platform: "instagram", fields: [{ id: "caption", name: "Caption", long: true }] },
    { id: "tiktok", name: "TikTok", platform: "tiktok", fields: [{ id: "caption", name: "Caption", long: true }] },
    { id: "youtube_short", name: "YouTube Shorts", platform: "youtube", fields: [{ id: "title", name: "Title" }, { id: "description", name: "Description", long: true }] },
  ],
  long: [
    { id: "youtube", name: "YouTube", platform: "youtube", fields: [{ id: "title", name: "Title" }, { id: "description", name: "Description", long: true }, { id: "tags", name: "Tags" }] },
  ],
};
export type PostPackage = Record<string, { fields?: Record<string, string>; postedAt?: number | null; link?: string }>;

export type Video = {
  id: string;
  title: string;
  format: Format;
  stage: Stage;
  script: string;
  notes: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
  sourceCreator: string | null;
  suggested: boolean;
  post: PostPackage;
  thumbnailUrl: string | null;
  postVersionId: string | null;
  createdAt: number;
  updatedAt: number;
  stageChangedAt: number;
  readyAt: number | null;
  postedAt: number | null;
  archivedAt: number | null;
  openComments: number;
  versions: number;
};

export type ScriptVersion = { id: string; number: number; script: string; note: string | null; author: string; createdAt: number };
export type EditVersion = {
  id: string;
  number: number;
  url: string;
  name: string;
  size: number | null;
  mime: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  note: string | null;
  author: string;
  createdAt: number;
};
export type Comment = {
  id: string;
  target: "script" | "edit";
  versionId: string | null;
  atSeconds: number | null;
  quote: string | null;
  body: string;
  reply: string | null;
  author: string;
  resolvedAt: number | null;
  createdAt: number;
};

export type Settings = {
  creatorName: string;
  niche: string;
  timezone: string;
  /** A posting day starts at this hour, so a post at 1am counts for the night before. */
  dayStartHour: number;
  goals: { shortsPerDay: number; longPerWeek: number };
  checkins: string[];
  notify: { checkins: boolean; outliers: boolean; growth: boolean; stuck: boolean; ideas: boolean };
  feedRefreshHours: number;
  growthHour: number;
  ideas: { enabled: boolean; hour: number };
  onboardingDismissed: boolean;
};

export type FeedPost = {
  id: string;
  platform: Platform;
  url: string;
  title: string;
  thumbnail: string | null;
  format: "short" | "long" | "post";
  publishedAt: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  engagement: number | null;
  /** Views against this creator's usual, allowing for age. Null when unknown. */
  ratio: number | null;
  tooEarly: boolean;
  creator: { id: string; handle: string; name: string | null; avatar: string | null };
};

export type Creator = {
  id: string;
  platform: Platform;
  handle: string;
  url: string;
  name: string | null;
  avatar: string | null;
  checkedAt: number | null;
  error: string | null;
  posts: number;
};

export type PostingDay = { day: string; shorts: number; long: number; hit: boolean | null };
export type PostingStatus = {
  today: { day: string; shorts: number; long: number; goal: number; resetsAt: number };
  week: { start: string; long: number; longGoal: number; shorts: number; shortsGoal: number; days: PostingDay[] };
  onTrack: boolean;
  streak: number;
};

export type Notification = { id: number; kind: string; title: string; body: string | null; url: string | null; createdAt: number; readAt: number | null };
