// The agent tools. The MCP server (/api/mcp) lists exactly these, so any AI
// that speaks MCP (Claude, ChatGPT, Cursor, Codex, Gemini CLI...) can run the
// whole machine: read the feed, write scripts, handle comments, upload edits.
import { z } from "zod";
import { STAGE_IDS, type Stage } from "@/lib/types";
import { addCreator, feedPosts, getFeedPost, listCreators, refreshCreator, removeCreator } from "./feed";
import { growthSummary } from "./growth";
import { notify, pushDeviceCount } from "./notify";
import { postingStatus } from "./posting";
import { getSettings, updateSettings } from "./settings";
import { activeProvider, setActiveProvider, setProviderKey } from "./providers";
import { runChecks } from "./checks";
import { checkAccount, setAccount } from "./growth";
import { s3Config, saveS3Config, testS3 } from "./storage";
import { isValidTimeZone } from "@/lib/time";
import {
  addComment, commentVideoId, createUpload, createVideo, finishUpload, getVideo, listComments, listEditVersions, listScriptVersions,
  listVideos, moveVideo, pipeline, saveScriptVersion, setArchived, setPosted, setReady, updateComment, updateVideo,
} from "./videos";

export type ToolContext = { baseUrl: string };
type Tool<S extends z.ZodObject> = {
  name: string;
  description: string;
  input: S;
  run: (args: z.infer<S>, ctx: ToolContext) => Promise<unknown> | unknown;
};
const tool = <S extends z.ZodObject>(t: Tool<S>) => t as unknown as Tool<z.ZodObject>;

const id = z.string().min(1).max(64);
const stage = z.enum(STAGE_IDS as [Stage, ...Stage[]]);
const videoLink = (ctx: ToolContext, videoId: string, extra = "") => `${ctx.baseUrl}/videos/${videoId}${extra}`;

function slimVideo(v: ReturnType<typeof getVideo>, ctx: ToolContext) {
  return {
    id: v.id, title: v.title, format: v.format, stage: v.stage, link: videoLink(ctx, v.id),
    ready: !!v.readyAt, posted: !!v.postedAt, archived: !!v.archivedAt, suggestedByAi: v.suggested,
    sourceUrl: v.sourceUrl, openComments: v.openComments, editVersions: v.versions,
    inStageSince: new Date(v.stageChangedAt).toISOString(),
  };
}

const platform = z.enum(["instagram", "tiktok", "youtube", "x"]);

/** One shape for a comment everywhere the tools return one. */
function slimComment(c: ReturnType<typeof listComments>[number], videoId: string) {
  return {
    id: c.id, on: c.target, quote: c.quote, atSeconds: c.atSeconds,
    editVersion: c.versionId ? listEditVersions(videoId).find((e) => e.id === c.versionId)?.number ?? null : null,
    body: c.body, reply: c.reply, resolved: !!c.resolvedAt, by: c.author,
  };
}

export const TOOLS = [
  tool({
    name: "get_setup_status",
    description:
      "Setup checklist and live checks (ok true = works, false = broken, null = not set up or optional, nothing wrong): which steps are done, whether TikHub (with balance) and the storage bucket actually work, and what to do next. Use it to set the machine up for the owner, and again to verify.",
    input: z.object({}),
    run: () => runChecks(),
  }),
  tool({
    name: "save_data_key",
    description:
      "Save the key for the social data provider (TikHub unless the owner uses another; get_setup_status lists them). Feed and Growth need it. Write-only: it can never be read back. Returns whether it works. Never repeat a key in chat.",
    input: z.object({ key: z.string().min(10).max(500), provider: z.string().optional().describe("Provider id; defaults to the active one (tikhub)") }),
    run: async (a) => {
      if (a.provider && a.provider !== activeProvider().id) setActiveProvider(a.provider);
      setProviderKey(a.provider ?? activeProvider().id, a.key);
      return (await runChecks()).checks[0];
    },
  }),
  tool({
    name: "configure_storage",
    description:
      "Keep edit versions and pictures in an S3-compatible bucket (recommended: Cloudflare R2) instead of the server's disk. Tests write, read and delete before saving. For R2 the endpoint is https://<ACCOUNT_ID>.r2.cloudflarestorage.com and the token needs Object Read & Write on the bucket. Never repeat the secret in chat.",
    input: z.object({
      endpoint: z.string().regex(/^https?:\/\/\S+$/i, "An http(s) address"),
      bucket: z.string().min(3).max(63),
      access_key_id: z.string().min(8),
      secret_access_key: z.string().min(16),
      region: z.string().optional().describe("Leave out for R2 (auto)"),
    }),
    run: async (a) => {
      if (s3Config()?.source === "env") throw Error("Storage is set in the server's .env; change it there.");
      const c = { endpoint: a.endpoint, bucket: a.bucket, accessKeyId: a.access_key_id, secretAccessKey: a.secret_access_key, region: a.region };
      await testS3(c);
      saveS3Config(c);
      return { ok: true, bucket: a.bucket, detail: "Bucket works. New uploads go there; files already on disk keep working." };
    },
  }),
  tool({
    name: "update_settings",
    description: "Set the owner's posting goal, time zone, name, niche and check-in times. Ask the owner what goal is realistic for them.",
    input: z.object({
      shorts_per_day: z.number().int().min(0).max(20).optional(),
      long_per_week: z.number().int().min(0).max(20).optional(),
      timezone: z.string().optional().describe("IANA name, e.g. Europe/Amsterdam"),
      creator_name: z.string().max(100).optional(),
      niche: z.string().max(300).optional(),
      checkins: z.array(z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/)).max(4).optional().describe("Times like 12:00 when a check-in fires if behind"),
    }),
    run: (a) => {
      if (a.timezone && !isValidTimeZone(a.timezone)) throw Error("Unknown time zone.");
      const s = getSettings();
      return updateSettings({
        goals: { shortsPerDay: a.shorts_per_day ?? s.goals.shortsPerDay, longPerWeek: a.long_per_week ?? s.goals.longPerWeek },
        ...(a.timezone ? { timezone: a.timezone } : {}),
        ...(a.creator_name !== undefined ? { creatorName: a.creator_name } : {}),
        ...(a.niche !== undefined ? { niche: a.niche } : {}),
        ...(a.checkins ? { checkins: a.checkins } : {}),
      });
    },
  }),
  tool({
    name: "set_own_account",
    description: "Track one of the owner's own accounts in Growth (one per platform): a profile link or @handle. It's checked right away and then daily.",
    input: z.object({ platform, profile: z.string().min(2).max(300) }),
    run: async (a) => {
      const id = setAccount(a.platform, a.profile);
      const r = await checkAccount(id).catch((e: Error) => ({ error: e.message }));
      return { platform: a.platform, ...r };
    },
  }),
  tool({
    name: "get_overview",
    description:
      "Start here. Today's posting against the goal, the video pipeline (counts per stage, bottleneck, what's closest to posting), the best feed posts this week and follower totals.",
    input: z.object({}),
    run: (_a, ctx) => {
      const p = pipeline();
      const g = growthSummary(30);
      return {
        settings: { niche: getSettings().niche, goals: getSettings().goals },
        posting: postingStatus(),
        pipeline: { ...p, next: p.next.map((v) => slimVideo(v, ctx)) },
        topFeedThisWeek: feedPosts({ days: 7, sort: "ratio", limit: 5 }).map((f) => ({
          id: f.id, url: f.url, creator: f.creator.handle, views: f.views, timesUsual: f.ratio, title: f.title.slice(0, 200),
        })),
        growth: { followers: g.total.followers, lastWeek: g.total.week, engagement30d: g.period.engagement, views30d: g.period.views },
      };
    },
  }),
  tool({
    name: "list_videos",
    description: "List videos on the board, newest first. Stages: idea, script, film, edit, post.",
    input: z.object({ stage: stage.optional(), archived: z.boolean().optional().describe("Only archived videos") }),
    run: (a, ctx) =>
      listVideos({ archived: a.archived }).filter((v) => !a.stage || v.stage === a.stage).map((v) => slimVideo(v, ctx)),
  }),
  tool({
    name: "get_video",
    description:
      "One video in full: script, notes, post package (text per platform), script versions, edit versions with their file links, and every comment (with the script words or the moment in an edit it points at).",
    input: z.object({ video_id: id }),
    run: (a, ctx) => {
      const v = getVideo(a.video_id);
      return {
        ...slimVideo(v, ctx),
        script: v.script,
        notes: v.notes,
        post: v.post,
        thumbnailUrl: v.thumbnailUrl ? ctx.baseUrl + v.thumbnailUrl : null,
        scriptVersions: listScriptVersions(v.id).map((s) => ({ number: s.number, note: s.note, author: s.author, createdAt: new Date(s.createdAt).toISOString() })),
        editVersions: listEditVersions(v.id).map((e) => ({
          id: e.id, number: e.number, name: e.name, note: e.note, durationSeconds: e.duration, width: e.width, height: e.height,
          reviewLink: videoLink(ctx, v.id, `?tab=edit&v=${e.number}`),
        })),
        comments: listComments(v.id).map((c) => slimComment(c, v.id)),
      };
    },
  }),
  tool({
    name: "create_video",
    description: "Add a video. It starts in Ideas unless you give a stage. Use source_url to credit a post it's based on.",
    input: z.object({
      title: z.string().min(1).max(300),
      format: z.enum(["short", "long"]).optional().describe("short = Reels/TikTok/Shorts, long = YouTube"),
      stage: stage.optional(),
      script: z.string().optional(),
      notes: z.string().optional().describe("Hook, angle, references, links"),
      source_url: z.string().regex(/^https?:\/\/\S+$/i, "An http(s) link").optional(),
    }),
    // An idea an agent comes up with is marked as a suggestion (the sparkle on its card).
    run: (a, ctx) =>
      slimVideo(createVideo({ title: a.title, format: a.format, stage: a.stage, script: a.script, notes: a.notes, sourceUrl: a.source_url, suggested: (a.stage ?? "idea") === "idea" }), ctx),
  }),
  tool({
    name: "update_video",
    description:
      "Change a video's title, format, script, notes or post package. A new script is saved as the next numbered version (with your note), so the owner can compare and roll back; the result says which version. Post package keys: instagram { caption }, tiktok { caption }, youtube_short { title, description } for shorts; youtube { title, description, tags } for long videos, e.g. { instagram: { fields: { caption } } }. The result echoes the saved package.",
    input: z.object({
      video_id: id,
      title: z.string().optional(),
      format: z.enum(["short", "long"]).optional(),
      script: z.string().optional().describe("The whole script, plain text"),
      script_note: z.string().max(500).optional().describe("What changed in this script version, e.g. 'Punchier hook, cut the intro'"),
      notes: z.string().optional(),
      post: z.record(z.string(), z.object({ fields: z.record(z.string(), z.string()).optional(), link: z.string().optional() })).optional(),
    }),
    run: (a, ctx) => {
      const before = listScriptVersions(a.video_id)[0]?.number ?? 0;
      const v = updateVideo(a.video_id, { title: a.title, format: a.format, script: a.script, notes: a.notes, post: a.post }, "agent", a.script_note);
      const latest = listScriptVersions(a.video_id)[0];
      return {
        ...slimVideo(v, ctx),
        ...(a.script !== undefined ? { scriptSaved: true, scriptVersion: latest && latest.number > before ? latest.number : "unchanged" } : {}),
        ...(a.post ? { post: v.post } : {}),
      };
    },
  }),
  tool({
    name: "move_video",
    description: "Move a video to a stage, or 'next' / 'back' one stage.",
    input: z.object({ video_id: id, to: z.union([stage, z.enum(["next", "back"])]) }),
    run: (a, ctx) => slimVideo(moveVideo(a.video_id, a.to), ctx),
  }),
  tool({
    name: "set_video_status",
    description:
      "Mark a video ready to post (packaged, waiting; this also moves it to the post stage), posted (also moves it to post), or archived. Only mark posted when the owner says it went out.",
    input: z.object({ video_id: id, ready: z.boolean().optional(), posted: z.boolean().optional(), archived: z.boolean().optional() }),
    run: (a, ctx) => {
      if (a.ready !== undefined) setReady(a.video_id, a.ready);
      if (a.posted !== undefined) setPosted(a.video_id, a.posted);
      if (a.archived !== undefined) setArchived(a.video_id, a.archived);
      return slimVideo(getVideo(a.video_id), ctx);
    },
  }),
  tool({
    name: "save_script_version",
    description: "Save the current script as a numbered version with a short note (update_video already does this for scripts you write).",
    input: z.object({ video_id: id, note: z.string().max(500).optional() }),
    run: (a) => saveScriptVersion(a.video_id, a.note ?? null, "agent"),
  }),
  tool({
    name: "add_comment",
    description:
      "Comment on a video's script (quote = the exact words it's about) or on an edit version (version_number + at_seconds for a moment).",
    input: z.object({
      video_id: id,
      body: z.string().min(1).max(5000),
      quote: z.string().max(1000).optional(),
      version_number: z.number().int().positive().optional(),
      at_seconds: z.number().min(0).optional(),
    }),
    run: (a) => {
      const version = a.version_number ? listEditVersions(a.video_id).find((e) => e.number === a.version_number) : undefined;
      if (a.version_number && !version) throw Error(`There is no edit version ${a.version_number}.`);
      return slimComment(addComment(a.video_id, { body: a.body, quote: a.quote, versionId: version?.id, atSeconds: a.at_seconds, target: version ? "edit" : "script" }, "agent"), a.video_id);
    },
  }),
  tool({
    name: "resolve_comment",
    description: "Reply to a comment with what you changed, and mark it resolved (or reopen it with resolved: false).",
    input: z.object({ comment_id: id, reply: z.string().max(5000).optional(), resolved: z.boolean().default(true) }),
    run: (a) => {
      const c = updateComment(a.comment_id, { reply: a.reply, resolved: a.resolved });
      return slimComment(c, commentVideoId(c.id));
    },
  }),
  tool({
    name: "start_upload",
    description:
      "Upload a rendered edit (a new numbered version) or a thumbnail. Returns a URL: send the file there with an HTTP PUT (the response includes a ready curl command), then call finish_upload. Works for files of any size.",
    input: z.object({
      video_id: id,
      filename: z.string().min(1).max(200),
      kind: z.enum(["edit", "thumbnail"]).default("edit"),
      content_type: z.string().optional().describe("Defaults from the file name: video/mp4, video/quicktime, image/jpeg, image/png"),
      local_path: z.string().max(1000).optional().describe("Full path of the file on your machine, so the returned curl command works from any folder"),
    }),
    run: async (a, ctx) => {
      const up = await createUpload(a.video_id, a.kind, a.filename, a.content_type, ctx.baseUrl);
      return {
        ...up,
        curl: `curl -f -X PUT -H "content-type: ${up.headers["content-type"]}" --upload-file '${(a.local_path ?? a.filename).replace(/'/g, "'\\''")}' "${up.url}"`,
        next: "When the PUT succeeds, call finish_upload with this uploadId.",
      };
    },
  }),
  tool({
    name: "finish_upload",
    description: "Finish an upload after the PUT. For an edit this creates the next version and returns the review link to give the owner.",
    input: z.object({
      upload_id: z.string().min(10),
      note: z.string().max(2000).optional().describe("What changed in this version"),
      duration_seconds: z.number().positive().optional(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
    }),
    run: async (a, ctx) => {
      const r = await finishUpload(a.upload_id, { note: a.note, duration: a.duration_seconds, width: a.width, height: a.height }, "agent");
      if (r.kind === "thumbnail") return { thumbnail: "saved", video: slimVideo(r.video, ctx) };
      const videoId = r.videoId;
      await notify("agent", `Edit v${r.version.number} is ready to review`, r.version.note, `/videos/${videoId}?tab=edit&v=${r.version.number}`);
      return { version: r.version.number, reviewLink: videoLink(ctx, videoId, `?tab=edit&v=${r.version.number}`) };
    },
  }),
  tool({
    name: "list_feed",
    description:
      "Posts from the creators the owner follows, with views, engagement and timesUsual (views against that creator's usual, allowing for age; 3+ is a stand-out; sort 'ratio' sorts by it). Use it to find ideas that are working right now. Use format 'short' when looking for short-form ideas. Fields a platform doesn't give (YouTube likes and comments) are null.",
    input: z.object({
      days: z.number().int().min(0).max(365).default(14).describe("0 = all time"),
      platform: z.enum(["all", "instagram", "tiktok", "youtube", "x"]).default("all"),
      format: z.enum(["all", "short", "long", "post"]).default("all").describe("short = Reels/TikToks/Shorts, long = YouTube videos, post = X"),
      sort: z.enum(["latest", "views", "ratio", "engagement"]).default("ratio").describe("ratio = timesUsual"),
      query: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(20),
    }),
    run: (a) =>
      feedPosts({ days: a.days, platform: a.platform, format: a.format, sort: a.sort, q: a.query, limit: a.limit }).map((p) => ({
        id: p.id, platform: p.platform, url: p.url, creator: p.creator.handle, format: p.format,
        publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString() : null, views: p.views, likes: p.likes,
        comments: p.comments, engagement: p.engagement, timesUsual: p.ratio, caption: p.title.slice(0, 600),
      })),
  }),
  tool({
    name: "add_feed_post_to_ideas",
    description: "Turn a feed post into an idea on the owner's board, crediting the post as its source.",
    input: z.object({ post_id: z.string(), title: z.string().optional(), format: z.enum(["short", "long"]).optional() }),
    run: (a, ctx) => {
      const p = getFeedPost(a.post_id);
      return slimVideo(
        createVideo({
          title: a.title || p.title.split("\n")[0].slice(0, 100) || `Idea from @${p.handle.replace(/^@/, "")}`,
          format: a.format ?? (p.format === "long" ? "long" : "short"),
          sourceUrl: p.url,
          sourceTitle: p.title.slice(0, 1000),
          sourceCreator: p.handle,
        }),
        ctx,
      );
    },
  }),
  tool({
    name: "list_creators",
    description: "Creators the Feed follows.",
    input: z.object({}),
    run: () => listCreators(),
  }),
  tool({
    name: "follow_creator",
    description: "Follow a creator in the Feed by profile link (instagram.com/..., tiktok.com/@..., youtube.com/@..., x.com/...). Their posts are read right away.",
    input: z.object({ profile_url: z.string().min(3) }),
    run: async (a) => {
      const r = addCreator(a.profile_url);
      if (!r.existed) await refreshCreator(r.id).catch(() => null);
      return listCreators().find((c) => c.id === r.id);
    },
  }),
  tool({
    name: "unfollow_creator",
    description: "Stop following a creator. Only when the owner asks.",
    input: z.object({ creator_id: id }),
    run: (a) => {
      removeCreator(a.creator_id);
      return { ok: true };
    },
  }),
  tool({
    name: "get_growth",
    description: "The owner's own accounts: followers and change, views and engagement for the period, and recent posts with stand-outs (times = views against that platform's usual).",
    input: z.object({ days: z.number().int().min(7).max(365).default(30) }),
    run: (a) => {
      const g = growthSummary(a.days);
      return { ...g, accounts: g.accounts.map(// eslint-disable-next-line @typescript-eslint/no-unused-vars
        ({ series: _s, ...rest }) => rest), total: { ...g.total, series: undefined }, posts: g.posts.slice(0, 40) };
    },
  }),
  tool({
    name: "send_notification",
    description: "Notify the owner (bell and phone push). Use it for things they asked to hear about, not routine progress.",
    input: z.object({ title: z.string().min(1).max(200), body: z.string().max(1000).optional(), path: z.string().regex(/^\/(?![\/\\])\S*$/, "A page in this app, starting with one /").optional().describe("A page in the app, e.g. /videos/abc") }),
    run: async (a) => {
      await notify("agent", a.title, a.body, a.path);
      const devices = pushDeviceCount();
      return { bell: true, phonePush: devices > 0 ? `sent to ${devices} device${devices > 1 ? "s" : ""}` : "no devices have notifications turned on yet, so only the bell shows it" };
    },
  }),
];

export function toolList() {
  return TOOLS.map((t) => {
    const schema = z.toJSONSchema(t.input, { io: "input" }) as Record<string, unknown>;
    delete schema.$schema;
    return { name: t.name, description: t.description, inputSchema: schema };
  });
}

export async function callTool(name: string, args: unknown, ctx: ToolContext) {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw Error(`Unknown tool ${name}`);
  const parsed = t.input.parse(args ?? {});
  return t.run(parsed, ctx);
}
