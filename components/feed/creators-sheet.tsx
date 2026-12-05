"use client";
import { AlertCircle, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { PlatformIcon } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act, request } from "@/lib/client";
import { relative } from "@/lib/format";
import { displayHandle } from "@/lib/platforms";
import type { Creator, Platform } from "@/lib/types";

export function CreatorsSheet({ open, onOpenChange, creators, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; creators: Creator[]; onChange: () => void }) {
  const [profile, setProfile] = useState("");
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [busy, setBusy] = useState(false);
  const isLink = /[./]/.test(profile);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const lines = profile.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setBusy(true);
    for (const line of lines) await act(() => request("/api/feed/creators", { body: { profile: line, platform: /[./]/.test(line) ? undefined : platform } }));
    setBusy(false);
    setProfile("");
    onChange();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Creators</SheetTitle>
          <SheetDescription>Their posts are checked every few hours. Each check costs about a tenth of a cent with TikHub; YouTube with a Google key is free.</SheetDescription>
        </SheetHeader>
        <form onSubmit={add} className="space-y-2 px-4">
          <Input value={profile} onChange={(e) => setProfile(e.target.value)} placeholder="Paste profile links, or @handle" autoFocus />
          <div className="flex gap-2">
            {!isLink && profile.trim() && (
              <Select value={platform} onValueChange={(p) => setPlatform(p as Platform)}>
                <SelectTrigger className="w-36" aria-label="Platform">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="tiktok">TikTok</SelectItem>
                  <SelectItem value="youtube">YouTube</SelectItem>
                  <SelectItem value="x">X</SelectItem>
                </SelectContent>
              </Select>
            )}
            <Button type="submit" disabled={busy || !profile.trim()} className="flex-1">
              {busy ? <Loader2 className="animate-spin" /> : <Plus />} Follow
            </Button>
          </div>
        </form>
        <div className="group-list mx-4 mt-5 mb-6">
          {!creators.length && <p className="px-4 py-6 text-center text-[13px] text-muted-foreground">No one yet.</p>}
          {creators.map((c) => (
            <div key={c.id} className="group-row">
              {c.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.avatar} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full bg-secondary object-cover" />
              ) : (
                <PlatformIcon platform={c.platform} size={36} className="rounded-full" />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-[15px] font-medium">
                  <PlatformIcon platform={c.platform} size={14} />
                  {c.name || displayHandle(c.platform, c.handle)}
                </p>
                <p className="truncate text-[12px] text-muted-foreground">
                  {c.error ? (
                    <span className="flex items-center gap-1 text-destructive">
                      <AlertCircle className="size-3" /> {c.error}
                    </span>
                  ) : c.checkedAt ? (
                    `${c.posts} posts · checked ${relative(c.checkedAt)}`
                  ) : (
                    "Reading posts…"
                  )}
                </p>
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Unfollow ${c.handle}`}
                title="Unfollow"
                onClick={async () => {
                  if (!confirm(`Unfollow ${displayHandle(c.platform, c.handle)}? Their saved posts are removed.`)) return;
                  await act(() => request(`/api/feed/creators/${c.id}`, { method: "DELETE" }));
                  onChange();
                }}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
