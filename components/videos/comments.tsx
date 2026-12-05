"use client";
import { Check, CornerDownRight, RotateCcw, Trash2, Bot } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { act, request } from "@/lib/client";
import { duration, relative } from "@/lib/format";
import type { Comment } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CommentItem({ c, onChange, onJump }: { c: Comment; onChange: () => void; onJump?: (c: Comment) => void }) {
  return (
    <div className={cn("group rounded-xl px-3 py-2.5 transition-colors", c.resolvedAt ? "opacity-60" : "bg-raised")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {(c.atSeconds != null || c.quote) && (
            <button
              type="button"
              onClick={() => onJump?.(c)}
              className="mb-1 block max-w-full truncate text-left text-[12px] font-medium text-primary"
              title={c.quote ?? undefined}
            >
              {c.atSeconds != null ? duration(c.atSeconds) : `“${c.quote}”`}
            </button>
          )}
          <p className="text-[14px] leading-snug whitespace-pre-wrap">{c.body}</p>
          {c.reply && (
            <p className="mt-1.5 flex gap-1.5 text-[13px] text-muted-foreground">
              <CornerDownRight className="mt-0.5 size-3.5 shrink-0" />
              {c.reply}
            </p>
          )}
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
            {c.author !== "you" && <Bot className="size-3" />}
            {c.author === "you" ? "You" : c.author === "ai" ? "AI" : "Agent"} · {relative(c.createdAt)}
          </p>
        </div>
        <div className="flex shrink-0 gap-0.5 md:opacity-0 md:group-hover:opacity-100">
          <Button
            size="icon-xs"
            variant="ghost"
            title={c.resolvedAt ? "Reopen" : "Resolve"}
            aria-label={c.resolvedAt ? "Reopen" : "Resolve"}
            onClick={async () => {
              await act(() => request(`/api/comments/${c.id}`, { method: "PATCH", body: { resolved: !c.resolvedAt } }));
              onChange();
            }}
          >
            {c.resolvedAt ? <RotateCcw /> : <Check />}
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            title="Delete"
            aria-label="Delete comment"
            onClick={async () => {
              await act(() => request(`/api/comments/${c.id}`, { method: "DELETE" }));
              onChange();
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CommentList({ comments, onChange, onJump, empty }: { comments: Comment[]; onChange: () => void; onJump?: (c: Comment) => void; empty: string }) {
  const [showDone, setShowDone] = useState(false);
  const open = comments.filter((c) => !c.resolvedAt);
  const done = comments.filter((c) => c.resolvedAt);
  return (
    <div className="space-y-1.5">
      {!comments.length && <p className="px-1 py-3 text-[13px] text-muted-foreground">{empty}</p>}
      {open.map((c) => (
        <CommentItem key={c.id} c={c} onChange={onChange} onJump={onJump} />
      ))}
      {done.length > 0 && (
        <button className="px-1 pt-1 text-[13px] font-medium text-muted-foreground" onClick={() => setShowDone((x) => !x)}>
          {showDone ? "Hide" : "Show"} {done.length} resolved
        </button>
      )}
      {showDone && done.map((c) => <CommentItem key={c.id} c={c} onChange={onChange} onJump={onJump} />)}
    </div>
  );
}

export function CommentBox({
  label,
  context,
  onSubmit,
  onClearContext,
}: {
  label: string;
  context?: React.ReactNode;
  onSubmit: (body: string) => Promise<unknown>;
  onClearContext?: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!body.trim()) return;
    setBusy(true);
    const ok = await act(() => onSubmit(body.trim()));
    setBusy(false);
    if (ok !== undefined) setBody("");
  };
  return (
    <div className="rounded-xl bg-secondary p-2">
      {context && (
        <div className="mb-1.5 flex items-center gap-2 px-1 text-[12px] text-primary">
          <span className="min-w-0 flex-1 truncate">{context}</span>
          {onClearContext && (
            <button className="text-muted-foreground" onClick={onClearContext}>
              Clear
            </button>
          )}
        </div>
      )}
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={label}
        rows={2}
        className="min-h-0 resize-none bg-transparent px-1 py-1 focus-visible:ring-0"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
        }}
      />
      <div className="flex justify-end">
        <Button size="sm" onClick={send} disabled={busy || !body.trim()}>
          Comment
        </Button>
      </div>
    </div>
  );
}

export const postComment = (videoId: string, body: Record<string, unknown>) => request(`/api/videos/${videoId}/comments`, { body });
