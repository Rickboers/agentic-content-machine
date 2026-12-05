"use client";
import { Check, CircleCheck, Copy, Download, ImagePlus, Loader2, Package } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { PlatformIcon } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { act, request, uploadFile } from "@/lib/client";
import { POST_TARGETS, type PostPackage } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { Detail } from "./video-page";

export function PostTab({ detail, refresh }: { detail: Detail; refresh: () => void }) {
  const v = detail.video;
  const [post, setPost] = useState<PostPackage>(v.post);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Text changed elsewhere (an agent) replaces what's here, unless you're typing.
  const [seen, setSeen] = useState(v.post);
  const [typing, setTyping] = useState(false);
  if (v.post !== seen) {
    setSeen(v.post);
    if (!typing) setPost(v.post);
  }
  const [thumbBusy, setThumbBusy] = useState(false);
  const thumbInput = useRef<HTMLInputElement>(null);
  const targets = POST_TARGETS[v.format];
  const postVideo = detail.editVersions.find((e) => e.id === v.postVersionId) ?? detail.editVersions[0];

  const save = (target: string, patch: PostPackage[string]) => {
    const next = { ...post, [target]: { ...post[target], ...patch, fields: { ...post[target]?.fields, ...patch.fields } } };
    setPost(next);
    setTyping(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      void act(() => request(`/api/videos/${v.id}`, { method: "PATCH", body: { post: { [target]: next[target] } } }));
    }, 600);
  };

  const status = async (body: Record<string, boolean>, done?: string) => {
    await act(() => request(`/api/videos/${v.id}/status`, { body }), done);
    refresh();
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        {targets.map((t) => {
          const entry = post[t.id] ?? {};
          return (
            <section key={t.id} className="panel p-4">
              <div className="mb-3 flex items-center gap-2.5">
                <PlatformIcon platform={t.platform} size={26} />
                <h3 className="flex-1 text-[16px] font-semibold">{t.name}</h3>
                <Button
                  size="sm"
                  variant={entry.postedAt ? "default" : "secondary"}
                  onClick={() => save(t.id, { postedAt: entry.postedAt ? null : Date.now() })}
                >
                  {entry.postedAt ? <Check /> : <CircleCheck />}
                  {entry.postedAt ? "Posted" : "Mark posted"}
                </Button>
              </div>
              <div className="space-y-3">
                {t.fields.map((f) => {
                  const value = entry.fields?.[f.id] ?? "";
                  return (
                    <div key={f.id}>
                      <div className="mb-1 flex items-center justify-between px-1">
                        <label className="text-[13px] font-medium text-muted-foreground">{f.name}</label>
                        {f.id === "title" && <span className={cn("text-[12px] tabular", value.length > 100 ? "text-destructive" : "text-muted-foreground")}>{value.length}/100</span>}
                      </div>
                      <div className="relative">
                        {f.long ? (
                          <Textarea value={value} onChange={(e) => save(t.id, { fields: { [f.id]: e.target.value } })} rows={4} className="pr-11" />
                        ) : (
                          <Input value={value} onChange={(e) => save(t.id, { fields: { [f.id]: e.target.value } })} className="pr-11" />
                        )}
                        <CopyButton text={value} label={`Copy ${f.name.toLowerCase()}`} />
                      </div>
                    </div>
                  );
                })}
                {entry.postedAt && (
                  <Input placeholder="Link to the post (optional)" value={entry.link ?? ""} onChange={(e) => save(t.id, { link: e.target.value })} />
                )}
              </div>
            </section>
          );
        })}
      </div>

      <div className="space-y-4">
        <section className="panel p-3">
          <h3 className="px-1 pb-2 text-[13px] font-semibold text-muted-foreground">Thumbnail</h3>
          <button
            onClick={() => thumbInput.current?.click()}
            className={cn("relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-secondary", v.format === "long" ? "aspect-video" : "aspect-[9/16] max-h-80")}
          >
            {v.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.thumbnailUrl} alt="Thumbnail" className="size-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-1 text-[13px] text-muted-foreground">
                {thumbBusy ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
                Add a thumbnail or cover
              </span>
            )}
          </button>
          <input
            ref={thumbInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setThumbBusy(true);
              await act(() => uploadFile(v.id, "thumbnail", f, {}));
              setThumbBusy(false);
              refresh();
            }}
          />
          {v.thumbnailUrl && (
            <Button size="sm" variant="ghost" className="mt-2" asChild>
              <a href={`${v.thumbnailUrl}?download=1`} download>
                <Download /> Download
              </a>
            </Button>
          )}
        </section>

        <section className="panel p-3">
          <h3 className="px-1 pb-2 text-[13px] font-semibold text-muted-foreground">Video</h3>
          {postVideo ? (
            <>
              <video src={postVideo.url} controls playsInline preload="metadata" className="max-h-72 w-full rounded-xl bg-black" />
              <Button size="sm" variant="secondary" className="mt-2 w-full" asChild>
                <a href={`${postVideo.url}?download=1`} download={postVideo.name}>
                  <Download /> Save v{postVideo.number} to this device
                </a>
              </Button>
            </>
          ) : (
            <p className="px-1 pb-1 text-[13px] text-muted-foreground">Upload an edit on the Edit tab first.</p>
          )}
        </section>

        <div className="flex flex-col gap-2">
          {!v.postedAt && (
            <Button size="lg" onClick={() => status({ posted: true }, "Posted. Nice work.")}>
              <CircleCheck /> Mark posted
            </Button>
          )}
          {!v.postedAt && (
            <Button size="lg" variant="secondary" onClick={() => status({ ready: !v.readyAt })}>
              <Package /> {v.readyAt ? "Not ready yet" : "Ready to post"}
            </Button>
          )}
          {v.postedAt && (
            <Button size="lg" variant="secondary" onClick={() => status({ posted: false })}>
              Undo posted
            </Button>
          )}
          <p className="px-2 text-center text-[12px] text-muted-foreground">You post by hand. Nothing here publishes for you.</p>
        </div>
      </div>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      className="absolute top-1 right-1"
      aria-label={label}
      title={label}
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => toast.error("Couldn't copy"));
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? <Check className="text-success" /> : <Copy />}
    </Button>
  );
}
