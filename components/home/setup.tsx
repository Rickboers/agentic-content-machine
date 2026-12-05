"use client";
import { Bell, Bot, Check, ChevronRight, KeyRound, Target, TrendingUp, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AccountForm } from "@/components/growth/accounts-sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { act, request, useApi } from "@/lib/client";
import { enablePush } from "@/lib/push-client";
import type { Platform, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

export type SetupState = { goal: boolean; data: boolean; accounts: boolean; creators: boolean; notifications: boolean; ai: boolean };
type Step = keyof SetupState;

const STEPS: { id: Step; title: string; text: string; icon: typeof Target; color: string; optional?: boolean }[] = [
  { id: "goal", title: "Set your posting goal", text: "How many shorts a day and long videos a week.", icon: Target, color: "#ff2d55" },
  { id: "data", title: "Add your TikHub key", text: "The one key Feed and Growth need.", icon: KeyRound, color: "#ff9500" },
  { id: "accounts", title: "Add your accounts", text: "Track your followers and every post.", icon: TrendingUp, color: "#34c759" },
  { id: "creators", title: "Follow creators", text: "See what's working for people you learn from.", icon: Users, color: "#af52de" },
  { id: "notifications", title: "Turn on notifications", text: "Check-ins and stand-out posts on your phone.", icon: Bell, color: "#007aff" },
  { id: "ai", title: "Connect AI", text: "Only if you want AI ideas and script help.", icon: Bot, color: "#5856d6", optional: true },
];

export function SetupCard({ setup, settings, onChange }: { setup: SetupState; settings: Settings; onChange: () => void }) {
  const [open, setOpen] = useState<Step | null>(null);
  const done = STEPS.filter((s) => setup[s.id]).length;
  return (
    <section className="mb-6">
      <div className="flex items-baseline justify-between px-1 pb-2">
        <h2 className="text-[20px] font-semibold tracking-tight">Get set up</h2>
        <div className="flex items-center gap-3">
          <span className="text-[13px] text-muted-foreground tabular">
            {done} of {STEPS.length}
          </span>
          <button
            className="text-[13px] text-primary"
            onClick={async () => {
              await act(() => request("/api/settings", { method: "PATCH", body: { onboardingDismissed: true } }));
              onChange();
            }}
          >
            Hide
          </button>
        </div>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(done / STEPS.length) * 100}%` }} />
      </div>
      <div className="group-list">
        {STEPS.map((s) => (
          <button key={s.id} onClick={() => setOpen(s.id)} className="group-row w-full text-left hover:bg-muted">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] text-white" style={{ background: s.color }}>
              <s.icon className="size-[17px]" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">
                <span className={cn(setup[s.id] && "text-muted-foreground line-through decoration-1")}>{s.title}</span>
                {s.optional && <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">Optional</span>}
              </span>
              <span className="block truncate text-[13px] text-muted-foreground">{s.text}</span>
            </span>
            {setup[s.id] ? (
              <span className="flex size-6 items-center justify-center rounded-full bg-success text-white">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            ) : (
              <ChevronRight className="size-4 text-tertiary" />
            )}
          </button>
        ))}
      </div>
      <StepDialog step={open} settings={settings} onClose={() => setOpen(null)} onChange={onChange} />
    </section>
  );
}

function StepDialog({ step, settings, onClose, onChange }: { step: Step | null; settings: Settings; onClose: () => void; onChange: () => void }) {
  return (
    <Dialog open={!!step} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {step === "goal" && <GoalStep settings={settings} onDone={() => (onChange(), onClose())} />}
        {step === "data" && <KeysStep onDone={() => (onChange(), onClose())} />}
        {step === "accounts" && <AccountsStep onChange={onChange} onClose={onClose} />}
        {step === "creators" && <CreatorsStep onDone={() => (onChange(), onClose())} />}
        {step === "notifications" && <NotificationsStep onDone={() => (onChange(), onClose())} />}
        {step === "ai" && <AiStep onDone={() => (onChange(), onClose())} />}
      </DialogContent>
    </Dialog>
  );
}

function Stepper({ label, value, onChange, max = 10 }: { label: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <div className="group-row">
      <span className="flex-1 text-[15px]">{label}</span>
      <div className="flex items-center gap-1 rounded-[10px] bg-secondary p-0.5">
        <button type="button" className="h-8 w-10 rounded-[8px] text-[18px] hover:bg-card disabled:opacity-40" disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>
          −
        </button>
        <span className="w-7 text-center text-[15px] font-semibold tabular">{value}</span>
        <button type="button" className="h-8 w-10 rounded-[8px] text-[18px] hover:bg-card disabled:opacity-40" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

export function GoalStep({ settings, onDone }: { settings: Settings; onDone: () => void }) {
  const [shorts, setShorts] = useState(settings.goals.shortsPerDay);
  const [long, setLong] = useState(settings.goals.longPerWeek);
  const [name, setName] = useState(settings.creatorName);
  const [niche, setNiche] = useState(settings.niche);
  const browserTz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";
  return (
    <>
      <DialogHeader>
        <DialogTitle>Your posting goal</DialogTitle>
        <DialogDescription>Be realistic: a goal you hit every day beats one you miss. The bar at the top keeps score.</DialogDescription>
      </DialogHeader>
      <div className="group-list bg-raised">
        <Stepper label="Shorts a day" value={shorts} onChange={setShorts} />
        <Stepper label="Long videos a week" value={long} onChange={setLong} />
      </div>
      <Input placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
      <Input placeholder="Your niche, e.g. AI tools for small businesses" value={niche} onChange={(e) => setNiche(e.target.value)} />
      <p className="text-[12px] text-muted-foreground">Time zone: {browserTz}. Days run from 4am to 4am, so a late-night post counts for that evening.</p>
      <DialogFooter>
        <Button
          onClick={async () => {
            const ok = await act(() =>
              request("/api/settings", { method: "PATCH", body: { goals: { shortsPerDay: shorts, longPerWeek: long }, creatorName: name, niche, timezone: browserTz } }),
            );
            if (ok) onDone();
          }}
        >
          Save goal
        </Button>
      </DialogFooter>
    </>
  );
}

export function KeysStep({ onDone }: { onDone: () => void }) {
  const [tikhub, setTikhub] = useState("");
  const [youtube, setYoutube] = useState("");
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add your TikHub key</DialogTitle>
        <DialogDescription>One key reads public posts and numbers on Instagram, TikTok, YouTube and X. Nothing logs in to your accounts.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <label className="px-1 text-[13px] font-medium">TikHub key</label>
        <Input type="password" placeholder="Paste key" value={tikhub} onChange={(e) => setTikhub(e.target.value)} autoComplete="off" />
        <p className="px-1 text-[12px] text-muted-foreground">
          Pay as you go, about $0.001 a check. Get one at{" "}
          <a className="text-primary" href="https://tikhub.io" target="_blank" rel="noreferrer">
            tikhub.io
          </a>
          .
        </p>
      </div>
      <details className="group rounded-xl bg-raised px-3 py-2.5">
        <summary className="cursor-pointer text-[13px] font-medium text-muted-foreground">Optional: a free YouTube key for better YouTube numbers</summary>
        <div className="mt-2 space-y-1.5">
          <p className="text-[12px] text-muted-foreground">
            Adds exact dates for Shorts, plus likes and comments. Free from{" "}
            <a className="text-primary" href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">
              Google Cloud
            </a>{" "}
            (enable YouTube Data API v3, then create an API key).
          </p>
          <Input type="password" placeholder="YouTube key" value={youtube} onChange={(e) => setYoutube(e.target.value)} autoComplete="off" />
        </div>
      </details>
      <DialogFooter>
        <Button
          disabled={!tikhub.trim() && !youtube.trim()}
          onClick={async () => {
            if (tikhub.trim()) await act(() => request("/api/settings/keys", { body: { name: "tikhub", value: tikhub.trim() } }));
            if (youtube.trim()) await act(() => request("/api/settings/keys", { body: { name: "youtube", value: youtube.trim() } }));
            toast.success("Saved");
            onDone();
          }}
        >
          Save
        </Button>
      </DialogFooter>
    </>
  );
}

function AccountsStep({ onChange, onClose }: { onChange: () => void; onClose: () => void }) {
  const { data, mutate } = useApi<{ platform: Platform; handle: string }[]>("/api/growth/accounts");
  return (
    <>
      <DialogHeader>
        <DialogTitle>Your accounts</DialogTitle>
        <DialogDescription>Add the ones you post on. They&apos;re checked once a day.</DialogDescription>
      </DialogHeader>
      <AccountForm accounts={data ?? []} onChange={() => (mutate(), onChange())} />
      <DialogFooter>
        <Button onClick={onClose}>Done</Button>
      </DialogFooter>
    </>
  );
}

function CreatorsStep({ onDone }: { onDone: () => void }) {
  const [links, setLinks] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Follow creators</DialogTitle>
        <DialogDescription>Paste profile links, one per line. Five to twenty in your niche works well.</DialogDescription>
      </DialogHeader>
      <Textarea
        rows={6}
        value={links}
        onChange={(e) => setLinks(e.target.value)}
        placeholder={"https://www.instagram.com/creator\nhttps://www.tiktok.com/@creator\nhttps://www.youtube.com/@creator\nhttps://x.com/creator"}
      />
      <DialogFooter>
        <Button variant="secondary" asChild>
          <Link href="/feed">Open Feed</Link>
        </Button>
        <Button
          disabled={busy || !links.trim()}
          onClick={async () => {
            setBusy(true);
            let added = 0;
            for (const line of links.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
              const r = await act(() => request("/api/feed/creators", { body: { profile: line } }));
              if (r) added++;
            }
            setBusy(false);
            if (added) {
              toast.success(`Following ${added}. Their posts are on the way.`);
              onDone();
            }
          }}
        >
          Follow
        </Button>
      </DialogFooter>
    </>
  );
}

function NotificationsStep({ onDone }: { onDone: () => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Notifications</DialogTitle>
        <DialogDescription>
          A nudge at your check-in times when you&apos;re behind, a ping when a post in your Feed takes off, and new ideas each morning. Turn on for each device you use.
        </DialogDescription>
      </DialogHeader>
      <p className="text-[13px] text-muted-foreground">On iPhone, first add this app to your Home Screen (Share → Add to Home Screen) and open it from there.</p>
      <DialogFooter>
        <Button
          onClick={async () => {
            const ok = await act(async () => {
              await enablePush();
              await request("/api/push/test", { method: "POST" });
              return true;
            }, "Notifications are on");
            if (ok) onDone();
          }}
        >
          <Bell /> Allow on this device
        </Button>
      </DialogFooter>
    </>
  );
}

function AiStep({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState("");
  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect AI (optional)</DialogTitle>
        <DialogDescription>Everything works without AI. Add it only if you want help with ideas and scripts, in either of two ways.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <label className="px-1 text-[13px] font-medium">Built-in: Anthropic API key</label>
        <Input type="password" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
        <p className="px-1 text-[12px] text-muted-foreground">Three ideas every morning from your Feed, and one-tap script drafts that work through your comments.</p>
      </div>
      <div className="rounded-xl bg-raised p-3 text-[13px]">
        <p className="font-medium">Your own agent (Claude, ChatGPT, Cursor, Codex…)</p>
        <p className="mt-0.5 text-muted-foreground">Connect it over MCP to write scripts, handle comments and upload edits from your computer.</p>
        <Link href="/settings#agents" className="mt-1.5 inline-block font-medium text-primary">
          Set up agent access
        </Link>
      </div>
      <DialogFooter>
        <Button
          disabled={!key.trim()}
          onClick={async () => {
            const ok = await act(() => request("/api/settings/keys", { body: { name: "anthropic", value: key.trim() } }), "AI is on");
            if (ok) onDone();
          }}
        >
          Save key
        </Button>
      </DialogFooter>
    </>
  );
}

