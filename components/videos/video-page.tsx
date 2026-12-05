"use client";
import { Archive, ArrowLeft, ArrowRight, CircleCheck, ExternalLink, MoreHorizontal, Package, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Segmented } from "@/components/segmented";
import { StagePill } from "@/components/stage";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { act, request, useApi } from "@/lib/client";
import { STAGES, type Comment, type EditVersion, type ScriptVersion, type Video } from "@/lib/types";
import { EditTab } from "./edit-tab";
import { PostTab } from "./post-tab";
import { ScriptTab } from "./script-tab";
import { useAutosave } from "./use-autosave";

export type Detail = { video: Video; scriptVersions: ScriptVersion[]; editVersions: EditVersion[]; comments: Comment[] };
type Tab = "script" | "edit" | "post";

export function VideoPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { data, mutate, error } = useApi<Detail>(`/api/videos/${id}`);
  const { data: meta } = useApi<{ hasAi: boolean }>("/api/videos", { revalidateOnFocus: false });
  const autosave = useAutosave(id);
  const [titleDraft, setTitle] = useState<string | null>(null);
  const [tabChoice, setTab] = useState<Tab | null>((params.get("tab") as Tab) || null);

  const v = data?.video;
  const title = titleDraft ?? v?.title ?? "";
  // Opens where the work is: the edit while editing, the post while posting.
  const tab: Tab | null = tabChoice ?? (v ? (v.stage === "edit" ? "edit" : v.stage === "post" ? "post" : "script") : null);

  if (error) return <p className="py-20 text-center text-muted-foreground">{error.message}</p>;
  if (!data || !v || !tab) return <div className="py-20" />;

  const stageIndex = STAGES.findIndex((s) => s.id === v.stage);
  const nextStage = STAGES[stageIndex + 1];
  const status = async (body: Record<string, boolean>) => {
    await act(() => request(`/api/videos/${id}/status`, { body }));
    mutate();
  };
  const move = async (to: string) => {
    await act(() => request(`/api/videos/${id}/move`, { body: { to } }));
    mutate();
  };

  return (
    <div className="pt-1">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/videos?stage=${v.stage}`}>
            <ArrowLeft /> Videos
          </Link>
        </Button>
        <span className="text-[12px] text-muted-foreground" aria-live="polite">
          {autosave.state === "saving" ? "Saving…" : autosave.state === "error" ? "Not saved, retrying" : autosave.state === "saved" ? "Saved" : ""}
        </span>
      </div>

      <input
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          if (e.target.value.trim()) autosave.save({ title: e.target.value });
        }}
        className="page-title w-full bg-transparent outline-none placeholder:text-tertiary"
        placeholder="Title"
        aria-label="Title"
        data-large
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StagePill stage={v.stage} />
        {v.archivedAt ? (
          <Button size="sm" variant="secondary" onClick={() => status({ archived: false })}>
            Restore
          </Button>
        ) : nextStage ? (
          <Button size="sm" onClick={() => move("next")}>
            {nextStage.name} <ArrowRight />
          </Button>
        ) : v.postedAt ? (
          <span className="flex items-center gap-1 text-[13px] font-medium text-success">
            <CircleCheck className="size-4" /> Posted
          </span>
        ) : (
          <Button size="sm" onClick={() => status({ posted: true })}>
            <CircleCheck /> Mark posted
          </Button>
        )}
        <Segmented
          size="sm"
          value={v.format}
          onChange={async (format) => {
            mutate({ ...data, video: { ...v, format } }, { revalidate: false });
            await act(() => request(`/api/videos/${id}`, { method: "PATCH", body: { format } }));
          }}
          options={[
            { value: "short", label: "Short" },
            { value: "long", label: "Long" },
          ]}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="More">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {stageIndex > 0 && (
              <DropdownMenuItem onClick={() => move("back")}>
                <ArrowLeft /> Back to {STAGES[stageIndex - 1].name}
              </DropdownMenuItem>
            )}
            {!v.postedAt && (
              <DropdownMenuItem onClick={() => status({ ready: !v.readyAt })}>
                <Package /> {v.readyAt ? "Not ready yet" : "Ready to post"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => status({ posted: !v.postedAt })}>
              <CircleCheck /> {v.postedAt ? "Not posted" : "Mark posted"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {!v.archivedAt && (
              <DropdownMenuItem onClick={() => status({ archived: true })}>
                <Archive /> Archive
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onClick={async () => {
                if (!confirm("Delete this video, its versions and comments? This can't be undone.")) return;
                await act(() => request(`/api/videos/${id}`, { method: "DELETE" }));
                router.push("/videos");
              }}
            >
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {v.readyAt && !v.postedAt && <span className="text-[13px] font-medium text-muted-foreground">Ready to post</span>}
      </div>

      {v.sourceUrl && (
        <a href={v.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex max-w-full items-center gap-1.5 text-[13px] text-primary">
          <ExternalLink className="size-3.5 shrink-0" />
          <span className="truncate">Based on {v.sourceCreator ? `@${v.sourceCreator}` : new URL(v.sourceUrl).hostname}</span>
        </a>
      )}

      <div className="sticky top-[52px] z-10 -mx-4 mt-5 mb-4 bg-background/85 px-4 py-2 backdrop-blur-xl md:static md:mx-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
        <Segmented
          value={tab}
          onChange={(t) => {
            setTab(t);
            router.replace(`/videos/${id}?tab=${t}`, { scroll: false });
          }}
          options={[
            { value: "script", label: `Script${data.comments.some((c) => c.target === "script" && !c.resolvedAt) ? " •" : ""}` },
            { value: "edit", label: `Edit${data.editVersions.length ? ` v${data.editVersions[0].number}` : ""}` },
            { value: "post", label: "Post" },
          ]}
        />
      </div>

      {tab === "script" && <ScriptTab detail={data} refresh={mutate} autosave={autosave} hasAi={!!meta?.hasAi} />}
      {tab === "edit" && <EditTab detail={data} refresh={mutate} initialVersion={Number(params.get("v")) || null} />}
      {tab === "post" && <PostTab detail={data} refresh={mutate} />}
    </div>
  );
}
