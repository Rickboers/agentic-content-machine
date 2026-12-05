"use client";
import { AlertCircle, ArrowDownRight, ArrowUpRight, AtSign, Loader2, RefreshCw, TrendingUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AreaChart } from "@/components/area-chart";
import { PlatformIcon, PLATFORM_NAMES } from "@/components/platform-icon";
import { PageHeader } from "@/components/shell/app-shell";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { act, request, useApi } from "@/lib/client";
import { compact, percent, relative, signed } from "@/lib/format";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AccountsSheet } from "./accounts-sheet";

export type GrowthData = {
  rangeDays: number;
  accounts: { id: string; platform: Platform; handle: string; url: string; checkedAt: number | null; error: string | null; followers: number | null; week: number | null; range: number | null }[];
  total: { followers: number; week: number | null; range: number | null; series: { day: string; followers: number | null }[] };
  period: {
    posts: number; views: number; likes: number; comments: number; shares: number; saves: number;
    engagement: number | null; previousEngagement: number | null; previousViews: number;
    byPlatform: { platform: Platform; posts: number; views: number; engagement: number | null }[];
  };
  posts: {
    id: string; platform: Platform; url: string; title: string; thumbnail: string | null; format: string; publishedAt: number | null;
    views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; engagement: number | null; times: number | null;
  }[];
};

type Sort = "latest" | "views" | "engagement" | "standout";

export function Growth() {
  const [days, setDays] = useState("30");
  const [sort, setSort] = useState<Sort>("latest");
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { data, mutate } = useApi<GrowthData>(`/api/growth?days=${days}`, { refreshInterval: (d) => (d?.accounts.some((a) => !a.checkedAt) ? 4000 : 0) });

  if (!data) return <div className="py-20" />;
  const p = data.period;
  const posts = [...data.posts].sort((a, b) =>
    sort === "views" ? (b.views ?? -1) - (a.views ?? -1) : sort === "engagement" ? (b.engagement ?? -1) - (a.engagement ?? -1) : sort === "standout" ? (b.times ?? 0) - (a.times ?? 0) : (b.publishedAt ?? 0) - (a.publishedAt ?? 0),
  );

  return (
    <div>
      <PageHeader title="Growth" subtitle="Your own accounts, checked once a day.">
        <Button variant="secondary" onClick={() => setAccountsOpen(true)}>
          <AtSign /> Accounts
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Check now"
          title="Check now"
          disabled={refreshing || !data.accounts.length}
          onClick={async () => {
            setRefreshing(true);
            const r = await act(() => request<{ errors: string[] }>("/api/growth/refresh", { method: "POST" }));
            setRefreshing(false);
            if (r?.errors.length) toast.error(r.errors.join("\n"));
            else if (r) toast.success("Up to date");
            mutate();
          }}
        >
          <RefreshCw className={cn(refreshing && "animate-spin")} />
        </Button>
      </PageHeader>

      {!data.accounts.length ? (
        <div className="panel flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--stage-post)_14%,transparent)] text-[var(--stage-post)]">
            <TrendingUp className="size-7" />
          </span>
          <h2 className="text-[19px] font-semibold">Add your own accounts</h2>
          <p className="mt-1 max-w-md text-[14px] text-muted-foreground">Followers, views and engagement for every post, checked daily. Posts it finds also count toward your posting goal.</p>
          <Button className="mt-5" onClick={() => setAccountsOpen(true)}>
            <AtSign /> Add accounts
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-4">
            <Segmented
              size="sm"
              value={days}
              onChange={setDays}
              options={[
                { value: "7", label: "7 days" },
                { value: "30", label: "30 days" },
                { value: "90", label: "90 days" },
              ]}
            />
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Followers" value={data.total.followers.toLocaleString("en")} change={data.total.range} changeLabel={`in ${days} days`} />
            <Tile label="Engagement rate" value={percent(p.engagement)} change={p.engagement != null && p.previousEngagement != null ? p.engagement - p.previousEngagement : null} changeLabel="vs before" asPercent />
            <Tile label="Views" value={compact(p.views)} change={p.previousViews ? p.views - p.previousViews : null} changeLabel="vs before" compactChange />
            <Tile label="Posts" value={String(p.posts)} sub={`${compact(p.likes)} likes · ${compact(p.comments)} comments`} />
          </div>

          <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="panel p-4">
              <h2 className="mb-3 text-[15px] font-semibold">Followers</h2>
              <AreaChart label="Followers" points={data.total.series.map((s) => ({ day: s.day, value: s.followers }))} />
            </section>
            <section className="group-list h-fit">
              {data.accounts.map((a) => {
                const bp = p.byPlatform.find((b) => b.platform === a.platform);
                return (
                  <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="group-row hover:bg-muted">
                    <PlatformIcon platform={a.platform} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold tabular">
                        {a.followers != null ? a.followers.toLocaleString("en") : "–"}
                        {a.week != null && a.week !== 0 && <span className={cn("ml-1.5 text-[12px] font-medium", a.week > 0 ? "text-success" : "text-destructive")}>{signed(a.week)} wk</span>}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {a.error ? (
                          <span className="flex items-center gap-1 text-destructive">
                            <AlertCircle className="size-3" />
                            {a.error}
                          </span>
                        ) : !a.checkedAt ? (
                          <span className="flex items-center gap-1">
                            <Loader2 className="size-3 animate-spin" /> Checking…
                          </span>
                        ) : (
                          `${PLATFORM_NAMES[a.platform]} · ${bp ? `${compact(bp.views)} views${bp.engagement != null ? ` · ${percent(bp.engagement)}` : ""}` : "no posts"}`
                        )}
                      </p>
                    </div>
                  </a>
                );
              })}
            </section>
          </div>

          <section className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
              <h2 className="text-[15px] font-semibold">Content</h2>
              <Segmented
                size="sm"
                value={sort}
                onChange={setSort}
                options={[
                  { value: "latest", label: "Latest" },
                  { value: "views", label: "Views" },
                  { value: "engagement", label: "Engaged" },
                  { value: "standout", label: "Stand-outs" },
                ]}
              />
            </div>
            {!posts.length && <p className="px-4 pb-6 text-[13px] text-muted-foreground">Posts appear after the first check.</p>}
            <div className="divide-y divide-border">
              {posts.slice(0, 60).map((post) => (
                <a key={post.id} href={post.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-secondary">
                    {post.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={post.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                    )}
                    <PlatformIcon platform={post.platform} size={16} className="absolute bottom-0.5 left-0.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{post.title || "Untitled"}</p>
                    <p className="text-[12px] text-muted-foreground">{relative(post.publishedAt)}</p>
                  </div>
                  <div className="text-right text-[12px] text-muted-foreground tabular">
                    <p>
                      {post.times != null && <span className="mr-1.5 rounded-full bg-[color-mix(in_srgb,var(--stage-film)_16%,transparent)] px-1.5 py-0.5 font-semibold text-foreground">{post.times.toFixed(1)}×</span>}
                      <span className="text-[14px] font-semibold text-foreground">{compact(post.views)}</span> views
                    </p>
                    <p>{post.engagement != null ? `${percent(post.engagement)} engaged` : post.likes != null ? `${compact(post.likes)} likes` : ""}</p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </>
      )}
      <AccountsSheet open={accountsOpen} onOpenChange={setAccountsOpen} accounts={data.accounts} onChange={() => mutate()} />
    </div>
  );
}

function Tile({ label, value, change, changeLabel, sub, asPercent, compactChange }: { label: string; value: string; change?: number | null; changeLabel?: string; sub?: string; asPercent?: boolean; compactChange?: boolean }) {
  const up = (change ?? 0) >= 0;
  return (
    <div className="panel px-4 py-3.5">
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-[26px] font-semibold tracking-tight tabular">{value}</p>
      {change != null ? (
        <p className={cn("flex items-center gap-0.5 text-[12px] font-medium", up ? "text-success" : "text-destructive")}>
          {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
          {asPercent ? `${(Math.abs(change) * 100).toFixed(1)} pts` : compactChange ? compact(Math.abs(change)) : Math.abs(change).toLocaleString("en")}
          <span className="font-normal text-muted-foreground"> {changeLabel}</span>
        </p>
      ) : (
        <p className="text-[12px] text-muted-foreground">{sub ?? " "}</p>
      )}
    </div>
  );
}
