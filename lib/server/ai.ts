// Built-in AI (optional, needs an Anthropic API key): three video ideas a day
// from what's working in your Feed, and script drafts and revisions that work
// through your open comments. Everything it writes is a version you can undo.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { compact } from "@/lib/format";
import { feedPosts } from "./feed";
import { growthSummary } from "./growth";
import { getSettings, secret } from "./settings";
import { createVideo, getVideo, listComments, listVideos, saveScriptVersion, updateComment } from "./videos";
import { run } from "./db";

export const hasAi = () => !!secret("anthropic");
const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

function client() {
  const key = secret("anthropic");
  if (!key) throw Error("Add an Anthropic API key in Settings to use AI.");
  return new Anthropic({ apiKey: key });
}

async function ask<T extends z.ZodType>(system: string, prompt: string, schema: T): Promise<z.infer<T>> {
  const response = await client().beta.messages.parse({
    model: MODEL(),
    max_tokens: 16000,
    // If the main model declines, the API retries on a suitable fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") throw Error("The model declined this request.");
  if (!response.parsed_output) throw Error("The model's answer couldn't be read. Try again.");
  return response.parsed_output as z.infer<T>;
}

const about = () => {
  const s = getSettings();
  return [
    s.creatorName ? `The creator is ${s.creatorName}.` : "",
    s.niche ? `Their niche: ${s.niche}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
};

const IdeasSchema = z.object({
  ideas: z
    .array(
      z.object({
        title: z.string().describe("Working title, under 80 characters"),
        format: z.enum(["short", "long"]),
        hook: z.string().describe("The first line said on camera"),
        why: z.string().describe("Why this should work now, in one or two sentences, citing the posts it builds on"),
        sources: z.array(z.string()).describe("URLs of the feed posts it builds on"),
      }),
    )
    .describe("Exactly three ideas"),
});

/** Three new ideas, added to the Ideas column marked as suggestions. */
export async function generateIdeas() {
  const top = feedPosts({ days: 14, sort: "ratio", limit: 25 }).filter((p) => p.ratio != null);
  const fresh = top.length >= 5 ? top : feedPosts({ days: 14, sort: "views", limit: 25 });
  if (!fresh.length) throw Error("Follow a few creators in Feed first, so ideas have something to build on.");
  const mine = growthSummary(30).posts.slice(0, 15);
  const board = listVideos().map((v) => v.title);
  const lines = (list: { title: string; views: number | null; url: string }[], extra: (p: never) => string = () => "") =>
    list.map((p) => `- ${compact(p.views)} views ${extra(p as never)}| ${p.title.replace(/\s+/g, " ").slice(0, 220)} | ${p.url}`).join("\n");

  const { ideas } = await ask(
    `You suggest short-form and long-form video ideas for a content creator. ${about()} Ideas must be specific, filmable by one person, and grounded in posts that are working right now. Never copy a post; find the angle it proves and make it the creator's own.`,
    [
      "Posts doing best against their creator's usual in the last two weeks:",
      lines(fresh, (p: { ratio: number | null }) => (p.ratio ? `(${p.ratio.toFixed(1)}x usual) ` : "")),
      mine.length ? `\nThe creator's own recent posts:\n${lines(mine)}` : "",
      board.length ? `\nAlready on their board (don't repeat):\n${board.slice(0, 60).map((t) => `- ${t}`).join("\n")}` : "",
      "\nSuggest three ideas.",
    ].join("\n"),
    IdeasSchema,
  );

  return ideas.slice(0, 3).map((idea) => {
    const notes = [`Hook: ${idea.hook}`, "", `Why now: ${idea.why}`, "", ...idea.sources.map((s) => `Source: ${s}`)].join("\n");
    return createVideo({ title: idea.title, format: idea.format, notes, sourceUrl: null, suggested: true });
  });
}

const ScriptSchema = z.object({
  script: z.string().describe("The full script, plain text, short paragraphs, what is said on camera"),
  summary: z.string().describe("One sentence on what changed"),
  replies: z.array(z.object({ commentId: z.string(), reply: z.string().describe("One sentence on how the comment was handled") })),
});

/** Write a first draft, or revise the script to handle every open script comment. */
export async function writeScript(videoId: string) {
  const v = getVideo(videoId);
  const open = listComments(videoId).filter((c) => c.target === "script" && !c.resolvedAt);
  const revising = v.script.trim().length > 0;
  const prompt = revising
    ? [
        `Revise this ${v.format === "long" ? "YouTube video" : "short-form video (under 60 seconds)"} script.`,
        `Title: ${v.title}`,
        v.notes ? `Notes:\n${v.notes}` : "",
        `Current script:\n"""\n${v.script}\n"""`,
        open.length
          ? `Handle every one of these comments:\n${open.map((c) => `- [${c.id}] ${c.quote ? `On "${c.quote}": ` : ""}${c.body}`).join("\n")}`
          : "There are no comments; tighten it: a stronger hook, shorter sentences, one clear payoff.",
      ]
    : [
        `Write a ${v.format === "long" ? "YouTube video script (8 to 12 minutes, with chapters as short headings)" : "short-form video script (30 to 50 seconds)"}.`,
        `Title: ${v.title}`,
        v.notes ? `Notes:\n${v.notes}` : "",
        v.sourceUrl ? `It is inspired by ${v.sourceUrl}${v.sourceTitle ? ` ("${v.sourceTitle.slice(0, 300)}")` : ""}. Take the angle, not the words.` : "",
      ];
  const out = await ask(
    `You are a script writer for a content creator. ${about()} Write the way people talk: short sentences, one idea per line, a hook in the first two seconds, no filler, no hashtags. Shots or demos go on their own line in square brackets.`,
    prompt.filter(Boolean).join("\n\n"),
    ScriptSchema,
  );
  if (revising) saveScriptVersion(videoId, "Before AI revision", "you");
  run("UPDATE videos SET script = ?, updated_at = ? WHERE id = ?", out.script, Date.now(), videoId);
  saveScriptVersion(videoId, out.summary, "ai");
  for (const r of out.replies) if (open.some((c) => c.id === r.commentId)) updateComment(r.commentId, { reply: r.reply, resolved: true });
  return { video: getVideo(videoId), summary: out.summary };
}
