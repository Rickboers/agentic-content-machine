"use client";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { act, request } from "@/lib/client";
import type { Format, Stage } from "@/lib/types";

/** New idea. A pasted list makes one idea per line. */
export function NewVideoDialog({
  open,
  onOpenChange,
  stage = "idea",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  stage?: Stage;
  onCreated?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<Format>("short");
  const [notes, setNotes] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => titleRef.current?.focus(), 50);
  }, [open]);

  async function save(another: boolean) {
    const titles = title.split("\n").map((t) => t.trim()).filter(Boolean);
    if (!titles.length) return;
    setBusy(true);
    const ok = await act(async () => {
      for (const t of titles)
        await request("/api/videos", { body: { title: t, format, stage, notes: titles.length === 1 ? notes : undefined, sourceUrl: titles.length === 1 && link ? link : undefined } });
      return true;
    }, titles.length > 1 ? `Added ${titles.length} ideas` : undefined);
    setBusy(false);
    if (!ok) return;
    onCreated?.();
    setTitle("");
    setNotes("");
    setLink("");
    if (another) titleRef.current?.focus();
    else onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{stage === "idea" ? "New idea" : "New video"}</DialogTitle>
          <DialogDescription>Paste a list to add one idea per line.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save(false);
          }}
        >
          <Input
            ref={titleRef}
            placeholder="What's the video?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (text.includes("\n")) {
                e.preventDefault();
                setTitle(text.trim());
              }
            }}
          />
          {title.includes("\n") && <p className="text-[13px] text-muted-foreground">{title.split("\n").filter((t) => t.trim()).length} ideas will be added.</p>}
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { value: "short", label: "Short" },
              { value: "long", label: "Long" },
            ]}
          />
          {!title.includes("\n") && (
            <>
              <Textarea placeholder="Notes: the hook, the angle, anything" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
              <Input placeholder="Reference link (optional)" value={link} onChange={(e) => setLink(e.target.value)} type="url" />
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" disabled={busy || !title.trim()} onClick={() => void save(true)}>
              Add another
            </Button>
            <Button type="submit" disabled={busy || !title.trim()}>
              <Plus />
              Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
