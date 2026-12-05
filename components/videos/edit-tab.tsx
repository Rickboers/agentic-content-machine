"use client";
import { Bot, Download, Film, Loader2, Star, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { act, readVideoMeta, request, uploadFile } from "@/lib/client";
import { bytes, duration, relative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CommentBox, CommentList, postComment } from "./comments";
import type { Detail } from "./video-page";

export function EditTab({ detail, refresh, initialVersion }: { detail: Detail; refresh: () => void; initialVersion: number | null }) {
  const versions = detail.editVersions;
  // The newest version shows unless one was picked (or linked to with ?v=).
  const [currentId, setCurrentId] = useState<string | null>(() => versions.find((e) => e.number === initialVersion)?.id ?? null);
  const current = versions.find((e) => e.id === currentId) ?? versions[0];
  const player = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(current?.duration ?? 0);
  const [progress, setProgress] = useState<number | null>(null);
  const [atMoment, setAtMoment] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setProgress(0);
    const meta = await readVideoMeta(file);
    const ok = await act(() => uploadFile(detail.video.id, "edit", file, meta, setProgress), "New version uploaded");
    setProgress(null);
    if (ok) refresh();
  }

  const comments = detail.comments.filter((c) => c.target === "edit" && c.versionId === current?.id).sort((a, b) => (a.atSeconds ?? 0) - (b.atSeconds ?? 0));
  const tall = current?.width && current?.height ? current.height > current.width : false;

  if (!current)
    return (
      <div className="panel">
        <DropZone onFile={upload} progress={progress} inputRef={fileInput} big />
      </div>
    );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-3">
        <div className={cn("overflow-hidden rounded-2xl bg-black", tall && "mx-auto w-fit")}>
          <video
            key={current.id}
            ref={player}
            src={current.url}
            controls
            playsInline
            preload="metadata"
            className={cn("mx-auto block w-full bg-black", tall ? "max-h-[64vh] w-auto" : "aspect-video")}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
          />
        </div>
        {length > 0 && comments.some((c) => c.atSeconds != null) && (
          <div className="relative h-3 rounded-full bg-secondary" aria-label="Comments on the timeline">
            {comments
              .filter((c) => c.atSeconds != null)
              .map((c) => (
                <button
                  key={c.id}
                  title={`${duration(c.atSeconds)} ${c.body}`}
                  onClick={() => player.current && (player.current.currentTime = c.atSeconds!)}
                  className={cn("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background", c.resolvedAt ? "bg-tertiary" : "bg-[var(--stage-edit)]")}
                  style={{ left: `${Math.min(100, (c.atSeconds! / length) * 100)}%` }}
                />
              ))}
          </div>
        )}

        <div className="panel p-3">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2">
            {versions.map((e) => (
              <button
                key={e.id}
                onClick={() => setCurrentId(e.id)}
                className={cn("flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-semibold tabular", e.id === current.id ? "bg-foreground text-background" : "bg-secondary")}
              >
                v{e.number}
                {detail.video.postVersionId === e.id && <Star className="size-3 fill-current" />}
              </button>
            ))}
            <div className="flex-1" />
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()} disabled={progress !== null}>
              {progress !== null ? <Loader2 className="animate-spin" /> : <Upload />}
              {progress !== null ? `${Math.round(progress * 100)}%` : "New version"}
            </Button>
            <input ref={fileInput} type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1">
              {current.author !== "you" && <Bot className="size-3.5" />}
              {current.author === "you" ? "Uploaded" : "From your agent"} {relative(current.createdAt)}
            </span>
            <span className="tabular">{duration(current.duration)}</span>
            {current.width && <span className="tabular">{current.width}×{current.height}</span>}
            <span className="tabular">{bytes(current.size)}</span>
          </div>
          {current.note && <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-[14px] whitespace-pre-wrap">{current.note}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={detail.video.postVersionId === current.id ? "default" : "secondary"}
              onClick={async () => {
                await act(() => request(`/api/videos/${detail.video.id}/post-version`, { body: { versionId: detail.video.postVersionId === current.id ? null : current.id } }));
                refresh();
              }}
            >
              <Star /> {detail.video.postVersionId === current.id ? "Used for the post" : "Use for the post"}
            </Button>
            <Button size="sm" variant="secondary" asChild>
              <a href={`${current.url}?download=1`} download={current.name}>
                <Download /> Download
              </a>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (!confirm(`Delete v${current.number}? Its comments stay on the video.`)) return;
                await act(() => request(`/api/edit-versions/${current.id}`, { method: "DELETE" }));
                setCurrentId(null);
                refresh();
              }}
            >
              <Trash2 /> Delete
            </Button>
          </div>
        </div>
      </div>

      <section className="panel h-fit p-3">
        <h3 className="flex items-center justify-between px-1 pb-2 text-[13px] font-semibold text-muted-foreground">
          <span>Comments on v{current.number}</span>
          <label className="flex items-center gap-1.5 font-normal">
            <input type="checkbox" checked={atMoment} onChange={(e) => setAtMoment(e.target.checked)} className="accent-[var(--primary)]" />
            At {duration(time)}
          </label>
        </h3>
        <CommentBox
          label={atMoment ? `What should change at ${duration(time)}?` : "A note on the whole version"}
          onSubmit={async (body) => {
            const r = await postComment(detail.video.id, { body, target: "edit", versionId: current.id, atSeconds: atMoment ? Math.round(time * 10) / 10 : null });
            refresh();
            return r;
          }}
        />
        <div className="mt-2">
          <CommentList
            comments={comments}
            onChange={refresh}
            empty="Pause where something's off and comment. Your agent reads these, makes the next version and uploads it here."
            onJump={(c) => {
              if (player.current && c.atSeconds != null) {
                player.current.currentTime = c.atSeconds;
                player.current.pause();
              }
            }}
          />
        </div>
        <p className="mt-3 px-1 text-[12px] text-muted-foreground">
          Editing with an AI agent on your computer? It can upload each render here.{" "}
          <Link href="/settings#agents" className="text-primary">
            Connect an agent
          </Link>
        </p>
      </section>
    </div>
  );
}

function DropZone({ onFile, progress, inputRef, big }: { onFile: (f: File) => void; progress: number | null; inputRef: React.RefObject<HTMLInputElement | null>; big?: boolean }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      className={cn("flex flex-col items-center justify-center rounded-2xl text-center transition-colors", big ? "px-6 py-16" : "p-6", over && "bg-[color-mix(in_srgb,var(--primary)_8%,transparent)]")}
    >
      <span className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--stage-edit)_14%,transparent)] text-[var(--stage-edit)]">
        <Film className="size-7" />
      </span>
      <h3 className="text-[17px] font-semibold">Upload your first cut</h3>
      <p className="mt-1 max-w-sm text-[14px] text-muted-foreground">
        Edit on your computer, then drop the render here. Each upload becomes a new version you can comment on, moment by moment.
      </p>
      <Button className="mt-4" onClick={() => inputRef.current?.click()} disabled={progress !== null}>
        {progress !== null ? <Loader2 className="animate-spin" /> : <Upload />}
        {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : "Choose video"}
      </Button>
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <p className="mt-4 text-[12px] text-muted-foreground">
        Or let your AI agent upload it.{" "}
        <Link href="/settings#agents" className="text-primary">
          How
        </Link>
      </p>
    </div>
  );
}
