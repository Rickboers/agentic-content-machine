"use client";
import { Archive, ChevronDown, Plus, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/app-shell";
import { Segmented } from "@/components/segmented";
import { StageDot } from "@/components/stage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { act, request, useApi } from "@/lib/client";
import { STAGES, type Stage, type Video } from "@/lib/types";
import { cn } from "@/lib/utils";
import { timestamp, useNow } from "@/lib/use-now";
import { useMedia } from "@/lib/use-media";
import { useQueryParam } from "@/lib/use-query";
import { NewVideoDialog } from "./new-video-dialog";
import { VideoCard, type CardAction } from "./video-card";

type Pipeline = { stages: { stage: Stage; count: number; waitingDays: number; stuck: number }[]; bottleneck: Stage | null; inProgress: number; ready: number; stuck: number };

export function Board() {
  const initialStage = useQueryParam("stage");
  const startNew = !!useQueryParam("new");
  const [archived, setArchived] = useState(false);
  const { data, mutate } = useApi<{ videos: Video[]; pipeline: Pipeline; hasAi: boolean }>(`/api/videos${archived ? "?archived=1" : ""}`);
  const [q, setQ] = useState("");
  const [format, setFormat] = useState<"all" | "short" | "long">("all");
  const [stageChoice, setPhoneStage] = useState<Stage | null>(null);
  const phoneStage: Stage = stageChoice ?? ((initialStage as Stage) || "idea");
  const [newChoice, setNewIn] = useState<Stage | null | undefined>(undefined);
  const newIn = newChoice === undefined ? (startNew ? "idea" : null) : newChoice;
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [showPosted, setShowPosted] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [expanded, setExpanded] = useState<Set<Stage>>(new Set());
  const CAP = 20;
  // Only the layout on screen is drawn: the whole line on wide screens, one stage on phones.
  const wide = useMedia("(min-width: 768px)");
  const now = useNow();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]") || e.metaKey || e.ctrlKey) return;
      if (e.key === "n") {
        e.preventDefault();
        setNewIn("idea");
      }
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("video-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const videos = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.videos ?? []).filter((v) => (format === "all" || v.format === format) && (!term || v.title.toLowerCase().includes(term)));
  }, [data, q, format]);

  async function action(v: Video, a: CardAction) {
    const optimistic = (patch: Partial<Video>) =>
      mutate((d) => d && { ...d, videos: d.videos.map((x) => (x.id === v.id ? { ...x, ...patch } : x)) }, { revalidate: false });
    const i = STAGES.findIndex((s) => s.id === v.stage);
    if (a === "next" || a === "back") {
      const to = STAGES[a === "next" ? i + 1 : i - 1]?.id;
      if (!to) return;
      optimistic({ stage: to, stageChangedAt: timestamp() });
      await act(() => request(`/api/videos/${v.id}/move`, { body: { to } }));
    } else if (a === "delete") {
      if (!confirm(`Delete "${v.title}" with its versions and comments? This can't be undone.`)) return;
      await act(() => request(`/api/videos/${v.id}`, { method: "DELETE" }), "Deleted");
    } else {
      const body =
        a === "ready" ? { ready: true } : a === "unready" ? { ready: false } : a === "posted" ? { posted: true } : a === "unposted" ? { posted: false } : { archived: a === "archive" };
      if (a === "posted") optimistic({ postedAt: timestamp(), stage: "post" });
      if (a === "archive") optimistic({ archivedAt: timestamp() });
      await act(() => request(`/api/videos/${v.id}/status`, { body }));
      if (a === "archive")
        toast("Archived", { action: { label: "Undo", onClick: () => void request(`/api/videos/${v.id}/status`, { body: { archived: false } }).then(() => mutate()) } });
      if (a === "posted") toast.success("Posted. Nice work.");
    }
    await mutate();
  }

  async function drop(stage: Stage, zone?: "ready" | "posted") {
    const v = data?.videos.find((x) => x.id === dragging);
    setDragging(null);
    setOver(null);
    if (!v) return;
    if (zone === "posted") return action(v, "posted");
    if (zone === "ready") return action(v, "ready");
    if (v.stage === stage) return;
    mutate((d) => d && { ...d, videos: d.videos.map((x) => (x.id === v.id ? { ...x, stage, stageChangedAt: timestamp() } : x)) }, { revalidate: false });
    await act(() => request(`/api/videos/${v.id}/move`, { body: { to: stage } }));
    await mutate();
  }

  async function suggestIdeas() {
    setThinking(true);
    await act(() => request("/api/ideas", { method: "POST" }), "3 new ideas added");
    setThinking(false);
    mutate();
  }

  const p = data?.pipeline;
  const lane = (stage: Stage) => {
    const here = videos.filter((v) => v.stage === stage);
    if (stage !== "post" || archived) return { working: here, ready: [], posted: [] };
    return {
      working: here.filter((v) => !v.readyAt && !v.postedAt),
      ready: here.filter((v) => v.readyAt && !v.postedAt).sort((a, b) => a.readyAt! - b.readyAt!),
      posted: here.filter((v) => v.postedAt).sort((a, b) => b.postedAt! - a.postedAt!),
    };
  };

  const column = (stage: Stage, phone = false) => {
    const s = STAGES.find((x) => x.id === stage)!;
    const { working, ready, posted } = lane(stage);
    const cards = (list: Video[]) =>
      list.map((v) => (
        <VideoCard
          key={v.id}
          video={v}
          now={now}
          onAction={(a) => void action(v, a)}
          draggable={!phone && !archived}
          dimmed={dragging === v.id}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", v.id);
            setDragging(v.id);
          }}
        />
      ));
    const dropZone = (key: string, onDrop: () => void) => ({
      onDragOver: (e: React.DragEvent) => {
        if (!dragging) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(key);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver((o) => (o === key ? null : o));
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onDrop();
      },
    });
    return (
      <section
        key={stage}
        {...(phone ? {} : dropZone(stage, () => void drop(stage)))}
        className={cn("flex min-w-0 flex-col rounded-[18px] transition-colors", !phone && "min-h-[50vh] bg-[color-mix(in_srgb,var(--foreground)_3.5%,transparent)] p-2", over === stage && "bg-[color-mix(in_srgb,var(--primary)_9%,transparent)] ring-2 ring-primary/40")}
      >
        {!phone && (
          <header className="flex min-w-0 items-center gap-1.5 px-1.5 pt-1 pb-2.5">
            <StageDot stage={stage} />
            <span className="text-[14px] font-semibold">{s.name}</span>
            <span className="text-[13px] text-muted-foreground tabular">{working.length}</span>
            {p?.bottleneck === stage && <span className="min-w-0 truncate rounded-full bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] px-1.5 py-0.5 text-[10px] font-semibold text-warning" title="Most waiting here">Bottleneck</span>}
            <div className="flex-1" />
            {!archived && (
              <Button size="icon-xs" variant="ghost" className="shrink-0" aria-label={`Add to ${s.name}`} title={`Add to ${s.name}`} onClick={() => setNewIn(stage)}>
                <Plus />
              </Button>
            )}
          </header>
        )}
        <div className="flex flex-col gap-2">
          {phone && stage === "idea" && !archived && (
            <button onClick={() => setNewIn("idea")} className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-dashed border-border text-[14px] font-medium text-primary">
              <Plus className="size-4" /> New idea
            </button>
          )}
          {cards(expanded.has(stage) ? working : working.slice(0, CAP))}
          {working.length > CAP && !expanded.has(stage) && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded((e) => new Set(e).add(stage))}>
              Show {working.length - CAP} more
            </Button>
          )}
          {!working.length && !ready.length && !posted.length && (
            <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">
              {archived ? "Nothing archived here." : stage === "idea" ? "Ideas you add, or ones from Feed, land here." : "Nothing here yet."}
            </p>
          )}
        </div>
        {stage === "post" && !archived && (
          <>
            <div {...(phone ? {} : dropZone("ready", () => void drop("post", "ready")))} className={cn("mt-3 rounded-[14px] p-1", over === "ready" && "bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] ring-2 ring-primary/40")}>
              <p className="px-1.5 pb-2 text-[13px] font-semibold text-muted-foreground">Ready to post · {ready.length}</p>
              <div className="flex flex-col gap-2">{cards(ready)}</div>
              {!ready.length && <p className="px-1.5 pb-1 text-[12px] text-muted-foreground">Packaged videos waiting to go out. They don&apos;t count as stuck.</p>}
            </div>
            <div {...(phone ? {} : dropZone("posted", () => void drop("post", "posted")))} className={cn("mt-2 rounded-[14px] p-1", over === "posted" && "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] ring-2 ring-success/40")}>
              <button className="flex w-full items-center gap-1 px-1.5 pb-2 text-[13px] font-semibold text-muted-foreground" onClick={() => setShowPosted((x) => !x)}>
                Posted · {posted.length}
                <ChevronDown className={cn("size-3.5 transition-transform", showPosted && "rotate-180")} />
              </button>
              {showPosted && <div className="flex flex-col gap-2">{cards(posted.slice(0, 30))}</div>}
            </div>
          </>
        )}
      </section>
    );
  };

  return (
    <div>
      <PageHeader title={archived ? "Archived" : "Videos"} subtitle={archived ? "Restore anything, or delete it for good." : "From idea to posted."}>
        {data?.hasAi && !archived && (
          <Button variant="secondary" onClick={suggestIdeas} disabled={thinking}>
            <Sparkles className={cn(thinking && "animate-pulse")} />
            {thinking ? "Thinking…" : "Suggest ideas"}
          </Button>
        )}
        {!archived && (
          <Button onClick={() => setNewIn("idea")}>
            <Plus /> New idea
          </Button>
        )}
      </PageHeader>

      {p && !archived && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Stat label="In progress" value={p.inProgress} />
          <Stat label="Ready to post" value={p.ready} />
          <Stat label="Stuck 7+ days" value={p.stuck} warn={p.stuck > 0} />
          <Stat label="Bottleneck" value={p.bottleneck ? STAGES.find((s) => s.id === p.bottleneck)!.name : "None"} onClick={p.bottleneck ? () => setPhoneStage(p.bottleneck!) : undefined} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1 md:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tertiary" />
          <Input id="video-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search videos" className="h-9 pl-9" />
          {q && (
            <button className="absolute top-1/2 right-2 -translate-y-1/2 text-tertiary" onClick={() => setQ("")} aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </div>
        <Segmented
          size="sm"
          value={format}
          onChange={setFormat}
          options={[
            { value: "all", label: "All" },
            { value: "short", label: "Short" },
            { value: "long", label: "Long" },
          ]}
        />
        <Button variant={archived ? "default" : "ghost"} size="sm" onClick={() => setArchived((a) => !a)}>
          <Archive /> Archived
        </Button>
      </div>

      {/* Phones: one stage at a time */}
      {!wide && (
      <div>
        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
          {STAGES.map((s) => {
            const n = lane(s.id).working.length;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setPhoneStage(s.id);
                  // Remember the stage in the address without asking the server for anything.
                  window.history.replaceState(null, "", `/videos?stage=${s.id}`);
                }}
                className={cn("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium", phoneStage === s.id ? "bg-foreground text-background" : "bg-secondary")}
              >
                <StageDot stage={s.id} />
                {s.name}
                <span className="tabular opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        {column(phoneStage, true)}
      </div>
      )}

      {/* Wide screens: the whole line */}
      {wide && (
        <div className="grid grid-cols-5 gap-3" onDragEnd={() => { setDragging(null); setOver(null); }}>
          {STAGES.map((s) => column(s.id))}
        </div>
      )}

      <NewVideoDialog open={!!newIn} onOpenChange={(o) => !o && setNewIn(null)} stage={newIn ?? "idea"} onCreated={() => mutate()} />
    </div>
  );
}

function Stat({ label, value, warn, onClick }: { label: string; value: React.ReactNode; warn?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} disabled={!onClick} className="panel flex min-w-[132px] flex-1 flex-col items-start px-4 py-3 text-left disabled:cursor-default">
      <span className="text-[12px] font-medium text-muted-foreground">{label}</span>
      <span className={cn("mt-0.5 text-[22px] font-semibold tracking-tight tabular", warn && "text-warning")}>{value}</span>
    </button>
  );
}
