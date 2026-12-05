"use client";
import { Flame, KeyRound, Loader2, Plus, RefreshCw, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PlatformIcon } from "@/components/platform-icon";
import { PageHeader } from "@/components/shell/app-shell";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { act, request, useApi } from "@/lib/client";
import { compact, percent, relative } from "@/lib/format";
import type { Creator, FeedPost, Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useQueryParam } from "@/lib/use-query";
import { CreatorsSheet } from "./creators-sheet";

type Sort = "latest" | "ratio" | "views" | "engagement";
type FeedData = { posts: FeedPost[]; top: FeedPost[]; creators: Creator[]; hasKey: boolean };

export function Feed() {
  const initialSort = useQueryParam("sort");
  const [days, setDays] = useState("30");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [sortChoice, setSort] = useState<Sort | null>(null);
  const sort: Sort = sortChoice ?? ((initialSort as Sort) || "latest");
  const [q, setQ] = useState("");
  const [creatorsOpen, setCreatorsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const url = `/api/feed?days=${days}&platform=${platform}&sort=${sort}&q=${encodeURIComponent(q)}`;
  const { data, mutate, isLoading } = useApi<FeedData>(url, { refreshInterval: (d) => (d?.creators.some((c) => !c.checkedAt) ? 4000 : 0) });
  const platforms = [...new Set(data?.creators.map((c) => c.platform))];

  const toIdea = async (p: FeedPost) => {
    const v = await act(() => request<{ id: string }>("/api/feed/to-idea", { body: { postId: p.id } }));
    if (v) toast.success("Added to Ideas", { action: { label: "Open", onClick: () => (window.location.href = `/videos/${v.id}`) } });
  };

  return (
    <div>
      <PageHeader title="Feed" subtitle="What's working for the creators you follow.">
        <Button variant="secondary" onClick={() => setCreatorsOpen(true)}>
          <Users /> Creators{data?.creators.length ? ` · ${data.creators.length}` : ""}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Check for new posts"
          title="Check for new posts"
          disabled={refreshing || !data?.creators.length}
          onClick={async () => {
            setRefreshing(true);
            const r = await act(() => request<{ added: number; errors: string[] }>("/api/feed/refresh", { method: "POST" }));
            setRefreshing(false);
            if (r) toast(r.added ? `${r.added} new posts` : "No new posts", { description: r.errors.slice(0, 2).join("\n") || undefined });
            mutate();
          }}
        >
          <RefreshCw className={cn(refreshing && "animate-spin")} />
        </Button>
      </PageHeader>

      {data && !data.hasKey && (
        <Link href="/settings#keys" className="panel mb-4 flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--stage-film)_15%,transparent)] text-[var(--stage-film)]">
            <KeyRound className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">Connect a data source</span>
            <span className="block text-[13px] text-muted-foreground">Add a TikHub key (all platforms) or a free YouTube key in Settings to read posts.</span>
          </span>
        </Link>
      )}

      {data && !data.creators.length ? (
        <div className="panel flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--stage-edit)_14%,transparent)] text-[var(--stage-edit)]">
            <Flame className="size-7" />
          </span>
          <h2 className="text-[19px] font-semibold">Follow the creators you learn from</h2>
          <p className="mt-1 max-w-md text-[14px] text-muted-foreground">
            Paste their profile links. Their posts show up here with how each one did against their usual, so the ideas that really work stand out.
          </p>
          <Button className="mt-5" onClick={() => setCreatorsOpen(true)}>
            <Plus /> Follow creators
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              value={days}
              onChange={setDays}
              options={[
                { value: "7", label: "Week" },
                { value: "30", label: "Month" },
                { value: "90", label: "3 months" },
                { value: "0", label: "All" },
              ]}
            />
            <div className="flex items-center gap-1">
              <button onClick={() => setPlatform("all")} className={cn("h-8 rounded-full px-3 text-[13px] font-medium", platform === "all" ? "bg-foreground text-background" : "bg-secondary")}>
                All
              </button>
              {platforms.map((p) => (
                <button
                  key={p}
                  onClick={() => setPlatform(platform === p ? "all" : p)}
                  className={cn("flex size-8 items-center justify-center rounded-full", platform === p ? "bg-foreground" : "bg-secondary")}
                  aria-pressed={platform === p}
                >
                  <PlatformIcon platform={p} size={18} />
                </button>
              ))}
            </div>
            <Select value={sort} onValueChange={(s) => setSort(s as Sort)}>
              <SelectTrigger className="h-8 w-auto gap-2 rounded-full border-0 bg-secondary text-[13px] font-medium" aria-label="Sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="latest">Latest</SelectItem>
                <SelectItem value="ratio">Beating their usual</SelectItem>
                <SelectItem value="views">Most views</SelectItem>
                <SelectItem value="engagement">Most engaging</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative min-w-[160px] flex-1 md:max-w-60">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tertiary" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search captions" className="h-8 rounded-full pl-9" />
              {q && (
                <button className="absolute top-1/2 right-2.5 -translate-y-1/2 text-tertiary" onClick={() => setQ("")} aria-label="Clear">
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          {sort === "latest" && !q && platform === "all" && (data?.top.length ?? 0) > 0 && (
            <section className="mb-6">
              <h2 className="section-title flex items-center gap-1.5">
                <Flame className="size-3.5 text-[var(--stage-film)]" /> Taking off this week
              </h2>
              <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
                {data!.top.map((p) => (
                  <div key={p.id} className="w-[260px] shrink-0 snap-start">
                    <PostCard post={p} onIdea={toIdea} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {isLoading && !data && (
            <div className="flex justify-center py-20">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}
          {data && !data.posts.length && (
            <p className="py-16 text-center text-[14px] text-muted-foreground">
              {data.creators.some((c) => !c.checkedAt) ? "Reading their posts…" : "No posts in this period. Try a longer one."}
            </p>
          )}
          <PostGrid key={url} posts={data?.posts ?? []} onIdea={toIdea} />
        </>
      )}

      <CreatorsSheet open={creatorsOpen} onOpenChange={setCreatorsOpen} creators={data?.creators ?? []} onChange={() => mutate()} />
    </div>
  );
}

/** Draws the first cards at once and the rest as you scroll to them. */
function PostGrid({ posts, onIdea }: { posts: FeedPost[]; onIdea: (p: FeedPost) => void }) {
  const [shown, setShown] = useState(16);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + 24), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, posts.length]);
  return (
    <>
      <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {posts.slice(0, shown).map((p) => (
          <PostCard key={p.id} post={p} onIdea={onIdea} />
        ))}
      </div>
      {shown < posts.length && <div ref={more} className="h-10" />}
    </>
  );
}

export function PostCard({ post: p, onIdea }: { post: FeedPost; onIdea?: (p: FeedPost) => void }) {
  const hot = (p.ratio ?? 0) >= 3;
  const good = !hot && (p.ratio ?? 0) >= 1.5;
  const tall = p.format !== "long";
  return (
    <article className="group">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-secondary">
        <a href={p.url} target="_blank" rel="noreferrer" className="absolute inset-0" aria-label={`Open on ${p.platform}`}>
          {p.thumbnail ? (
            <>
              {tall && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl" />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn("relative mx-auto h-full", tall ? "w-auto object-contain" : "w-full object-cover")} />
            </>
          ) : (
            <p className="line-clamp-4 px-4 pt-11 text-[14px] leading-snug">{p.title}</p>
          )}
        </a>
        <PlatformIcon platform={p.platform} size={24} className="pointer-events-none absolute top-2 left-2 shadow" />
        {onIdea && (
          <Button
            size="xs"
            variant="secondary"
            className="glass absolute top-2 right-2 opacity-100 shadow md:opacity-0 md:group-hover:opacity-100"
            onClick={() => onIdea(p)}
          >
            <Plus /> Idea
          </Button>
        )}
        {(hot || good) && (
          <span
            className={cn(
              "pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold text-white shadow tabular",
              hot ? "bg-[#ff6b00]" : "bg-[#248a3d]",
            )}
          >
            {hot && <Flame className="size-3" />}
            {p.ratio!.toFixed(1)}× usual
          </span>
        )}
      </div>
      <div className="mt-2.5 flex gap-2.5">
        {p.creator.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.creator.avatar} alt="" referrerPolicy="no-referrer" className="size-8 shrink-0 rounded-full bg-secondary object-cover" />
        ) : (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold uppercase">{p.creator.handle.replace("@", "")[0]}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[14px] leading-snug font-medium">{p.title || "Untitled"}</p>
          <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
            {p.creator.name || p.creator.handle} · {relative(p.publishedAt)}
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[12px] whitespace-nowrap text-muted-foreground tabular">
            <span>
              <span className="text-[15px] font-semibold text-foreground">{compact(p.views)}</span> views
            </span>
            {p.engagement != null && <span>· {percent(p.engagement)} engaged</span>}
            {p.tooEarly && <span>· too early to tell</span>}
          </p>
        </div>
      </div>
    </article>
  );
}
