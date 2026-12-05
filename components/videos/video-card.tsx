"use client";
import { ArchiveRestore, ArrowLeft, ArrowRight, Check, CircleCheck, Clock, MessageSquare, MoreHorizontal, Package, Sparkles, Trash2, Archive, Film } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { age } from "@/lib/format";
import { STAGES, type Video } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePrefetch } from "@/lib/client";

export type CardAction = "next" | "back" | "ready" | "unready" | "posted" | "unposted" | "archive" | "restore" | "delete";

export function VideoCard({
  video,
  now,
  onAction,
  draggable,
  onDragStart,
  dimmed,
}: {
  video: Video;
  now: number;
  onAction: (a: CardAction) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  dimmed?: boolean;
}) {
  const prefetch = usePrefetch();
  const [menu, setMenu] = useState<null | "ready" | "open">(null);
  const stuck = !video.postedAt && !video.readyAt && video.stage !== "idea" && now - video.stageChangedAt > 7 * 864e5;
  const last = video.stage === "post";
  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      className={cn(
        "group relative rounded-[14px] bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-border/60 transition-[transform,opacity] hover:ring-border dark:bg-raised",
        dimmed && "opacity-40",
      )}
    >
      <Link
        href={`/videos/${video.id}`}
        draggable={false}
        prefetch={false}
        className="absolute inset-0 rounded-[14px]"
        aria-label={video.title}
        onPointerEnter={() => prefetch(`/api/videos/${video.id}`)}
        onTouchStart={() => prefetch(`/api/videos/${video.id}`)}
      />
      <div className="pointer-events-none relative flex items-start gap-2">
        <p className="line-clamp-3 flex-1 text-[14px] leading-snug font-medium">{video.title}</p>
      </div>
      <div className="pointer-events-none relative mt-2.5 flex items-center gap-2 text-[12px] text-muted-foreground">
        <span className="rounded-md bg-secondary px-1.5 py-0.5 font-medium text-foreground/80">{video.format === "long" ? "Long" : "Short"}</span>
        {video.suggested && video.stage === "idea" && (
          <span className="flex items-center gap-0.5" title="Suggested by AI">
            <Sparkles className="size-3" />
          </span>
        )}
        {video.postedAt ? (
          <span className="flex items-center gap-1 text-success">
            <CircleCheck className="size-3.5" /> Posted {age(video.postedAt, now)} ago
          </span>
        ) : video.readyAt ? (
          <span className="flex items-center gap-1">
            <Package className="size-3.5" /> Ready {age(video.readyAt, now)}
          </span>
        ) : (
          <span className={cn("flex items-center gap-1 tabular", stuck && "text-warning")} title={video.stage === "idea" ? "Since added" : "In this stage"}>
            <Clock className="size-3" />
            {age(video.stage === "idea" ? video.createdAt : video.stageChangedAt, now)}
          </span>
        )}
        {video.versions > 0 && (
          <span className="flex items-center gap-0.5" title="Edit versions">
            <Film className="size-3" />v{video.versions}
          </span>
        )}
        {video.openComments > 0 && (
          <span className="flex items-center gap-0.5" title="Open comments">
            <MessageSquare className="size-3" />
            {video.openComments}
          </span>
        )}
      </div>
      <div className="absolute top-2 right-2 flex items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:has-[[data-state=open]]:opacity-100">
        {!video.archivedAt && !last && (
          <Button size="icon-xs" variant="secondary" aria-label={`Move to ${STAGES[STAGES.findIndex((s) => s.id === video.stage) + 1]?.name}`} title="Next stage" onClick={() => onAction("next")}>
            <ArrowRight />
          </Button>
        )}
        {!video.archivedAt && last && !video.postedAt && (
          <Button size="icon-xs" variant="secondary" aria-label="Mark posted" title="Mark posted" onClick={() => onAction("posted")}>
            <Check />
          </Button>
        )}
        {/* The menu is only built when it's first reached for, so long boards draw fast. */}
        {!menu ? (
          <Button size="icon-xs" variant="secondary" aria-label="More" onPointerEnter={() => setMenu("ready")} onFocus={() => setMenu("ready")} onClick={() => setMenu("open")}>
            <MoreHorizontal />
          </Button>
        ) : (
        <DropdownMenu defaultOpen={menu === "open"}>
          <DropdownMenuTrigger asChild>
            <Button size="icon-xs" variant="secondary" aria-label="More">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {video.archivedAt ? (
              <>
                <DropdownMenuItem onClick={() => onAction("restore")}>
                  <ArchiveRestore /> Restore
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => onAction("delete")}>
                  <Trash2 /> Delete for good
                </DropdownMenuItem>
              </>
            ) : (
              <>
                {video.stage !== "idea" && (
                  <DropdownMenuItem onClick={() => onAction("back")}>
                    <ArrowLeft /> Back a stage
                  </DropdownMenuItem>
                )}
                {(video.stage === "edit" || video.stage === "post") && !video.postedAt && (
                  <DropdownMenuItem onClick={() => onAction(video.readyAt ? "unready" : "ready")}>
                    <Package /> {video.readyAt ? "Not ready yet" : "Ready to post"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => onAction(video.postedAt ? "unposted" : "posted")}>
                  <CircleCheck /> {video.postedAt ? "Not posted" : "Mark posted"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onAction("archive")}>
                  <Archive /> Archive
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </div>
    </div>
  );
}
