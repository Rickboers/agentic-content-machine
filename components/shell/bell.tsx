"use client";
import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { request, useApi } from "@/lib/client";
import { relative } from "@/lib/format";
import type { Notification } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Bell({ unread, onSeen }: { unread: number; onSeen: () => void }) {
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const { data, mutate } = useApi<{ items: Notification[]; unread: number }>(open ? "/api/notifications" : null);
  return (
    <Popover
      open={open}
      onOpenChange={async (o) => {
        setOpen(o);
        if (o) {
          const list = await mutate();
          setFresh(new Set(list?.items.filter((n) => !n.readAt).map((n) => n.id)));
          // Seeing them is reading them.
          await request("/api/notifications", { method: "POST" }).catch(() => null);
          onSeen();
          if ("clearAppBadge" in navigator) (navigator as Navigator & { clearAppBadge: () => Promise<void> }).clearAppBadge().catch(() => null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `${unread} new notifications` : "Notifications"}>
          <BellIcon className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white tabular">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl p-0">
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <span className="text-[15px] font-semibold">Notifications</span>
          <Link href="/settings#notifications" onClick={() => setOpen(false)} className="text-[13px] text-primary">
            Settings
          </Link>
        </div>
        <div className="max-h-[60vh] overflow-y-auto pb-2">
          {!data?.items.length && <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">Nothing yet. Check-ins, stand-out posts and new ideas land here.</p>}
          {data?.items.map((n) => {
            const body = (
              <div className={cn("mx-2 rounded-xl px-2.5 py-2 transition-colors hover:bg-muted", fresh.has(n.id) && "bg-[color-mix(in_srgb,var(--primary)_8%,transparent)]")}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-medium leading-snug">{n.title}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">{relative(n.createdAt)}</span>
                </div>
                {n.body && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted-foreground">{n.body}</p>}
              </div>
            );
            return n.url ? (
              <Link key={n.id} href={n.url} onClick={() => setOpen(false)} className="block">
                {body}
              </Link>
            ) : (
              <div key={n.id}>{body}</div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
