"use client";
import { ChevronRight, Flame, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AreaChart } from "@/components/area-chart";
import { PostCard } from "@/components/feed/feed";
import { Rings } from "@/components/rings";
import { StageDot } from "@/components/stage";
import { Button } from "@/components/ui/button";
import { NewVideoDialog } from "@/components/videos/new-video-dialog";
import { act, request, useApi } from "@/lib/client";
import { age, compact, percent, signed } from "@/lib/format";
import { STAGES, type FeedPost, type PostingStatus, type Settings, type Stage, type Video } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SetupCard, type SetupState } from "./setup";

type Overview = {
  settings: Settings;
  setup: SetupState;
  posting: PostingStatus;
  pipeline: { stages: { stage: Stage; count: number; stuck: number }[]; bottleneck: Stage | null; inProgress: number; ready: number; stuck: number; next: Video[] };
  ideas: Video[];
  top: FeedPost[];
  growth: {
    followers: number; week: number | null; series: { day: string; followers: number | null }[]; engagement: number | null;
    previousEngagement: number | null; views: number; accounts: { platform: string }[];
  };
  hasAi: boolean;
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

export function Home() {
  const { data, mutate } = useApi<Overview>("/api/overview");
  const [newIdea, setNewIdea] = useState(false);
  const [thinking, setThinking] = useState(false);
  if (!data) return <div className="py-20" />;
  const { posting, pipeline, settings } = data;
  const allDone = Object.values(data.setup).every(Boolean);
  const showSetup = !settings.onboardingDismissed && !allDone;
  const today = new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
  const shortsLeft = Math.max(0, posting.today.goal - posting.today.shorts);

  return (
    <div>
      <div className="pt-1 pb-5 md:pt-3">
        <p className="text-[13px] font-semibold tracking-wide text-muted-foreground">{today}</p>
        <h1 className="page-title">
          {greeting()}
          {settings.creatorName ? `, ${settings.creatorName.split(" ")[0]}` : ""}
        </h1>
      </div>

      {showSetup && <SetupCard setup={data.setup} settings={settings} onChange={() => mutate()} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Today */}
        <section className="panel p-5">
          <div className="flex items-center gap-5">
            <Rings
              size={112}
              stroke={13}
              rings={[
                { label: "Shorts today", value: posting.today.shorts, goal: posting.today.goal, color: "var(--ring-shorts)" },
                { label: "Long this week", value: posting.week.long, goal: posting.week.longGoal, color: "var(--ring-long)" },
              ]}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <Metric color="var(--ring-shorts)" label="Shorts today" value={`${posting.today.shorts}/${posting.today.goal}`} />
              <Metric color="var(--ring-long)" label="Long this week" value={`${posting.week.long}/${posting.week.longGoal}`} />
              <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <Flame className="size-4 text-[var(--stage-film)]" />
                {posting.streak ? `${posting.streak}-day streak` : "Post today to start a streak"}
              </p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1.5">
            {posting.week.days.map((d) => (
              <div key={d.day} className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "h-1.5 w-full rounded-full",
                    d.hit === true ? "bg-[var(--ring-shorts)]" : d.hit === false ? "bg-[color-mix(in_srgb,var(--destructive)_35%,transparent)]" : "bg-secondary",
                  )}
                />
                <span className={cn("text-[11px]", d.day === posting.today.day ? "font-bold text-foreground" : "text-muted-foreground")}>
                  {new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[14px] text-muted-foreground">
            {posting.onTrack
              ? "You're on track. Anything more today is a bonus."
              : shortsLeft
                ? `${shortsLeft} short${shortsLeft > 1 ? "s" : ""} to go today${pipeline.ready ? `, and ${pipeline.ready} ready to post` : ""}.`
                : "Shorts done. A long video would put the week on pace."}
          </p>
        </section>

        {/* Pipeline */}
        <section className="panel p-5">
          <Header title="Videos" href="/videos" />
          <div className="mb-4 flex gap-1">
            {STAGES.map((s) => {
              const st = pipeline.stages.find((x) => x.stage === s.id);
              return (
                <Link key={s.id} href={`/videos?stage=${s.id}`} className="min-w-0 flex-1 rounded-xl bg-raised px-2 py-2 text-center hover:bg-muted">
                  <span className="block text-[20px] font-semibold tabular">{st?.count ?? 0}</span>
                  <span className="flex items-center justify-center gap-1 truncate text-[11px] text-muted-foreground">
                    <StageDot stage={s.id} className="size-1.5" />
                    {s.name}
                  </span>
                </Link>
              );
            })}
          </div>
          {pipeline.bottleneck && (
            <p className="mb-3 text-[13px] text-muted-foreground">
              Work is piling up in <span className="font-semibold text-foreground">{STAGES.find((s) => s.id === pipeline.bottleneck)!.name}</span>
              {pipeline.stuck ? `, ${pipeline.stuck} stuck for a week or more` : ""}.
            </p>
          )}
          <div className="space-y-1">
            {pipeline.next.map((v) => (
              <Link key={v.id} href={`/videos/${v.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted">
                <StageDot stage={v.stage} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{v.title}</span>
                <span className="text-[12px] text-muted-foreground tabular">{age(v.stageChangedAt)}</span>
              </Link>
            ))}
            {!pipeline.next.length && <p className="px-2 py-2 text-[14px] text-muted-foreground">Nothing in progress. Pick an idea and move it to Script.</p>}
          </div>
        </section>

        {/* Ideas */}
        <section className="panel p-5">
          <Header title="Ideas" href="/videos?stage=idea">
            <Button size="icon-sm" variant="ghost" aria-label="New idea" onClick={() => setNewIdea(true)}>
              <Plus />
            </Button>
          </Header>
          <div className="space-y-1">
            {data.ideas.map((v) => (
              <Link key={v.id} href={`/videos/${v.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted">
                {v.suggested ? <Sparkles className="size-4 shrink-0 text-[var(--stage-idea)]" /> : <StageDot stage="idea" />}
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{v.title}</span>
                <span className="text-[12px] text-muted-foreground">{v.format === "long" ? "Long" : "Short"}</span>
              </Link>
            ))}
            {!data.ideas.length && <p className="px-2 py-2 text-[14px] text-muted-foreground">No ideas yet. Add one, or tap + Idea on a post in Feed.</p>}
          </div>
          {data.hasAi && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              disabled={thinking}
              onClick={async () => {
                setThinking(true);
                await act(() => request("/api/ideas", { method: "POST" }), "3 new ideas added");
                setThinking(false);
                mutate();
              }}
            >
              <Sparkles className={cn(thinking && "animate-pulse")} /> {thinking ? "Thinking…" : "Suggest 3 ideas"}
            </Button>
          )}
        </section>

        {/* Growth */}
        <section className="panel p-5">
          <Header title="Growth" href="/growth" />
          {data.growth.accounts.length ? (
            <>
              <div className="mb-3 flex items-end gap-6">
                <div>
                  <p className="text-[28px] font-semibold tracking-tight tabular">{data.growth.followers.toLocaleString("en")}</p>
                  <p className="text-[13px] text-muted-foreground">
                    followers{data.growth.week != null && <span className={cn("ml-1 font-medium", data.growth.week >= 0 ? "text-success" : "text-destructive")}>{signed(data.growth.week)} this week</span>}
                  </p>
                </div>
                <div>
                  <p className="text-[20px] font-semibold tabular">{percent(data.growth.engagement)}</p>
                  <p className="text-[13px] text-muted-foreground">engaged · {compact(data.growth.views)} views</p>
                </div>
              </div>
              <AreaChart label="Followers" height={110} color="var(--stage-post)" points={data.growth.series.map((s) => ({ day: s.day, value: s.followers }))} />
            </>
          ) : (
            <p className="text-[14px] text-muted-foreground">Add your accounts to see followers and every post&apos;s numbers.</p>
          )}
        </section>
      </div>

      {data.top.length > 0 && (
        <section className="mt-6">
          <Header title="Taking off in your Feed" href="/feed?sort=ratio" />
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
            {data.top.map((p) => (
              <div key={p.id} className="w-[250px] shrink-0 snap-start">
                <PostCard
                  post={p}
                  onIdea={async (post) => {
                    await act(() => request("/api/feed/to-idea", { body: { postId: post.id } }), "Added to Ideas");
                    mutate();
                  }}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <NewVideoDialog open={newIdea} onOpenChange={setNewIdea} onCreated={() => mutate()} />
    </div>
  );
}

function Metric({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-[22px] leading-none font-semibold tracking-tight tabular">{value}</span>
      <span className="truncate text-[13px] text-muted-foreground">{label}</span>
    </div>
  );
}

function Header({ title, href, children }: { title: string; href: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <Link href={href} className="group flex items-center gap-1 text-[17px] font-semibold tracking-tight">
        {title}
        <ChevronRight className="size-4 text-tertiary transition-transform group-hover:translate-x-0.5" />
      </Link>
      {children}
    </div>
  );
}

