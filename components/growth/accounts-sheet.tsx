"use client";
import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";
import { PlatformIcon, PLATFORM_NAMES } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { act, request } from "@/lib/client";
import { displayHandle } from "@/lib/platforms";
import type { Platform } from "@/lib/types";

const ALL: Platform[] = ["instagram", "tiktok", "youtube", "x"];

export function AccountForm({ accounts, onChange }: { accounts: { platform: Platform; handle: string }[]; onChange: () => void }) {
  return (
    <div className="group-list">
      {ALL.map((p) => (
        <AccountRow key={p} platform={p} current={accounts.find((a) => a.platform === p)?.handle ?? null} onChange={onChange} />
      ))}
    </div>
  );
}

function AccountRow({ platform, current, onChange }: { platform: Platform; current: string | null; onChange: () => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="group-row"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value.trim()) return;
        setBusy(true);
        await act(() => request("/api/growth/accounts", { body: { platform, profile: value.trim() } }));
        setBusy(false);
        setValue("");
        onChange();
      }}
    >
      <PlatformIcon platform={platform} size={28} />
      {current ? (
        <>
          <span className="flex-1 truncate text-[15px] font-medium">{displayHandle(platform, current)}</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`Remove ${PLATFORM_NAMES[platform]}`}
            onClick={async () => {
              if (!confirm(`Stop tracking ${PLATFORM_NAMES[platform]}? Its history is removed.`)) return;
              await act(() => request(`/api/growth/accounts?platform=${platform}`, { method: "DELETE" }));
              onChange();
            }}
          >
            <X />
          </Button>
        </>
      ) : (
        <>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={platform === "youtube" ? "@channel or link" : "@handle or link"}
            className="h-9 flex-1 bg-transparent px-0"
            aria-label={`${PLATFORM_NAMES[platform]} account`}
          />
          {value.trim() && (
            <Button type="submit" size="icon-sm" disabled={busy} aria-label="Save">
              {busy ? <Loader2 className="animate-spin" /> : <Check />}
            </Button>
          )}
        </>
      )}
    </form>
  );
}

export function AccountsSheet({ open, onOpenChange, accounts, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; accounts: { platform: Platform; handle: string }[]; onChange: () => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Your accounts</SheetTitle>
          <SheetDescription>One per platform. Public numbers only: no passwords, no logins.</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <AccountForm accounts={accounts} onChange={onChange} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
