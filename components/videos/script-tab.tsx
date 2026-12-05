"use client";
import { History, MessageSquarePlus, Save, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { act, request } from "@/lib/client";
import { duration, relative, scriptStats } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CommentBox, CommentList, postComment } from "./comments";
import type { Detail } from "./video-page";
import type { useAutosave } from "./use-autosave";

export function ScriptTab({
  detail,
  refresh,
  autosave,
  hasAi,
}: {
  detail: Detail;
  refresh: () => void;
  autosave: ReturnType<typeof useAutosave>;
  hasAi: boolean;
}) {
  const v = detail.video;
  const [script, setScript] = useState(v.script);
  const [notes, setNotes] = useState(v.notes);
  const [quote, setQuote] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const sent = useRef(v.script);

  // A script changed elsewhere (an agent, AI, a restore) replaces the one here.
  useEffect(() => {
    if (v.script !== sent.current && autosave.state !== "saving") {
      setScript(v.script);
      sent.current = v.script;
    }
  }, [v.script, autosave.state]);

  const stats = scriptStats(script);
  const comments = detail.comments.filter((c) => c.target === "script");
  const open = comments.filter((c) => !c.resolvedAt).length;

  const captureSelection = () => {
    const el = area.current;
    if (!el) return;
    const text = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    setQuote(text.length > 1 ? text.slice(0, 600) : null);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="panel overflow-hidden">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-border px-2 py-1.5">
          <span className="px-2 text-[12px] whitespace-nowrap text-muted-foreground tabular">
            {stats.words} words · ~{duration(stats.seconds)}
          </span>
          <div className="flex-1" />
          <Button size="sm" variant="ghost" disabled={!quote} onClick={() => document.getElementById("script-comment")?.querySelector("textarea")?.focus()}>
            <MessageSquarePlus /> Comment
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await autosave.flush();
              const note = prompt("What changed in this version? (optional)") ?? undefined;
              await act(() => request(`/api/videos/${v.id}/script-versions`, { body: { note } }), "Version saved");
              refresh();
            }}
          >
            <Save /> Save version
          </Button>
          <Versions detail={detail} onRestore={refresh} />
          {hasAi && (
            <Button
              size="sm"
              variant="secondary"
              disabled={aiBusy}
              onClick={async () => {
                await autosave.flush();
                setAiBusy(true);
                const r = await act(() => request<{ summary: string }>(`/api/videos/${v.id}/ai`, { method: "POST" }));
                setAiBusy(false);
                if (r) toast.success(r.summary);
                refresh();
              }}
            >
              <Sparkles className={cn(aiBusy && "animate-pulse")} />
              {aiBusy ? "Writing…" : !script.trim() ? "Draft with AI" : open ? `Fix ${open} comment${open > 1 ? "s" : ""} with AI` : "Tighten with AI"}
            </Button>
          )}
        </div>
        <Textarea
          ref={area}
          value={script}
          onChange={(e) => {
            setScript(e.target.value);
            sent.current = e.target.value;
            autosave.save({ script: e.target.value });
          }}
          onSelect={captureSelection}
          onKeyUp={captureSelection}
          onMouseUp={captureSelection}
          placeholder={"Write the script here, or let your AI draft it.\n\nShort paragraphs read best on a phone. Select words to comment on them."}
          className="min-h-[55vh] resize-none rounded-none bg-transparent px-5 py-4 text-[17px] leading-[1.65] focus-visible:ring-0 md:px-7 md:py-6"
        />
        {stats.hook && (
          <div className="border-t border-border px-5 py-2.5 text-[12px] text-muted-foreground md:px-7">
            <span className="font-medium text-foreground/80">Hook:</span> {stats.hook.slice(0, 160)}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <section className="panel p-3" id="script-comment">
          <h3 className="px-1 pb-2 text-[13px] font-semibold text-muted-foreground">Comments{open ? ` · ${open} open` : ""}</h3>
          <CommentBox
            label={quote ? "What should change here?" : "Comment on the script (select words to point at them)"}
            context={quote ? `“${quote}”` : undefined}
            onClearContext={() => setQuote(null)}
            onSubmit={async (body) => {
              const r = await postComment(v.id, { body, target: "script", quote });
              setQuote(null);
              refresh();
              return r;
            }}
          />
          <div className="mt-2">
            <CommentList
              comments={comments}
              onChange={refresh}
              empty="Leave notes on lines to fix. Your AI or agent works through the open ones and resolves them."
              onJump={(c) => {
                const el = area.current;
                if (!el || !c.quote) return;
                const i = el.value.indexOf(c.quote);
                if (i < 0) return toast("That text has changed since the comment.");
                el.focus();
                el.setSelectionRange(i, i + c.quote.length);
              }}
            />
          </div>
        </section>
        <section className="panel p-3">
          <h3 className="px-1 pb-2 text-[13px] font-semibold text-muted-foreground">Notes</h3>
          <Textarea
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              autosave.save({ notes: e.target.value });
            }}
            placeholder="Angle, references, B-roll, thumbnail ideas…"
            className="min-h-28 resize-none bg-raised"
          />
        </section>
      </div>
    </div>
  );
}

function Versions({ detail, onRestore }: { detail: Detail; onRestore: () => void }) {
  const [viewing, setViewing] = useState<string | null>(null);
  const list = detail.scriptVersions;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost">
          <History /> {list.length ? `v${list[0].number}` : "Versions"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(420px,calc(100vw-24px))] rounded-2xl p-2">
        {!list.length && <p className="p-3 text-[13px] text-muted-foreground">No versions yet. Save one before a big rewrite; agents and AI save one each time they write.</p>}
        <div className="max-h-[60vh] overflow-y-auto">
          {list.map((s) => (
            <div key={s.id} className="rounded-xl p-2 hover:bg-muted">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold">v{s.number}</span>
                <span className="text-[12px] text-muted-foreground">
                  {s.author === "you" ? "You" : s.author === "ai" ? "AI" : "Agent"} · {relative(s.createdAt)}
                </span>
                <div className="flex-1" />
                <Button size="xs" variant="ghost" onClick={() => setViewing(viewing === s.id ? null : s.id)}>
                  {viewing === s.id ? "Hide" : "View"}
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={async () => {
                    await act(() => request(`/api/videos/${detail.video.id}/script-versions`, { body: { restore: s.id } }), `Restored v${s.number}`);
                    onRestore();
                  }}
                >
                  Restore
                </Button>
              </div>
              {s.note && <p className="mt-0.5 text-[13px] text-muted-foreground">{s.note}</p>}
              {viewing === s.id && <pre className="mt-2 max-h-64 overflow-y-auto rounded-lg bg-raised p-2.5 font-sans text-[13px] whitespace-pre-wrap">{s.script}</pre>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
