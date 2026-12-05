"use client";
import { Bell, Bot, Check, ChevronRight, Copy, Download, FolderOpen, KeyRound, Target, TrendingUp, Users } from "lucide-react";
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

export type SetupState = { goal: boolean; data: boolean; accounts: boolean; creators: boolean; notifications: boolean; ai: boolean; editing: boolean };
type Step = keyof SetupState;

const STEPS: { id: Step; title: string; text: string; icon: typeof Target; color: string; optional?: boolean }[] = [
  { id: "goal", title: "Set your posting goal", text: "How many shorts a day and long videos a week.", icon: Target, color: "#ff2d55" },
  { id: "data", title: "Add your TikHub key", text: "Only for Feed and Growth.", icon: KeyRound, color: "#ff9500", optional: true },
  { id: "accounts", title: "Add your accounts", text: "Your followers and every post (uses TikHub).", icon: TrendingUp, color: "#34c759", optional: true },
  { id: "creators", title: "Follow creators", text: "What's working for people you learn from (uses TikHub).", icon: Users, color: "#af52de", optional: true },
  { id: "notifications", title: "Turn on notifications", text: "Check-ins and stand-out posts on your phone.", icon: Bell, color: "#007aff", optional: true },
  { id: "ai", title: "Connect your AI agent", text: "Claude, ChatGPT, Cursor… for ideas, scripts and edits.", icon: Bot, color: "#5856d6", optional: true },
  { id: "editing", title: "Set up your editing folder", text: "A starter AGENTS.md so an agent edits and uploads versions.", icon: FolderOpen, color: "#ff3b30", optional: true },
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
        {step === "editing" && <EditingStep onDone={onChange} />}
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
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add your TikHub key</DialogTitle>
        <DialogDescription>One key reads public posts and numbers on Instagram, TikTok, YouTube and X. Nothing logs in to your accounts.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Input type="password" placeholder="Paste your TikHub key" value={tikhub} onChange={(e) => setTikhub(e.target.value)} autoComplete="off" />
        <p className="px-1 text-[12px] text-muted-foreground">
          Pay as you go, about $0.001 a check. Sign up at{" "}
          <a className="text-primary" href="https://tikhub.io" target="_blank" rel="noreferrer">
            tikhub.io
          </a>
          , add a few dollars of credit, and create an API key in the dashboard. Using another data provider? Pick it in Settings.
        </p>
      </div>
      <DialogFooter>
        <Button
          disabled={!tikhub.trim()}
          onClick={async () => {
            const ok = await act(() => request("/api/settings/keys", { body: { value: tikhub.trim() } }), "Saved");
            if (ok) onDone();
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
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const url = `${origin}/api/mcp`;
  const claude = `claude mcp add --scope user --transport http content-machine ${url} --header "Authorization: Bearer ${token}"`;
  const json = JSON.stringify({ mcpServers: { "content-machine": { type: "http", url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect your AI agent (optional)</DialogTitle>
        <DialogDescription>
          The agent you already use (Claude Code, Cursor, Codex, Claude Desktop…) works in this app over MCP: ideas from your Feed, scripts from your comments, new edit versions. No API key needed here.
        </DialogDescription>
      </DialogHeader>
      {!token ? (
        <>
          <p className="text-[13px] text-muted-foreground">
            Fastest from a terminal in the app&apos;s folder: <code className="rounded bg-raised px-1">npm run connect -- --claude</code> adds it to Claude Code for you. Or connect any agent here:
          </p>
          <DialogFooter>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await act(() => request<{ token: string }>("/api/settings/token", { body: { name: "AI agent" } }));
                setBusy(false);
                if (r) {
                  setToken(r.token);
                  onDone();
                }
              }}
            >
              <Bot /> {busy ? "Connecting…" : "Connect an agent"}
            </Button>
          </DialogFooter>
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-[13px] font-medium text-warning">Copy what you need now: the token isn&apos;t shown again (you can always make a new one).</p>
          <Snippet label="Claude Code: paste in a terminal" value={claude} />
          <Snippet label="Cursor, Claude Desktop, VS Code and others: MCP config" value={json} />
        </div>
      )}
    </>
  );
}

function Snippet({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[13px] font-medium">{label}</span>
        <Button
          size="xs"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value).catch(() => toast.error("Couldn't copy"));
            setDone(true);
          }}
        >
          {done ? <Check /> : <Copy />} {done ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="max-h-36 overflow-y-auto rounded-xl bg-raised p-2.5 font-mono text-[11px] break-all whitespace-pre-wrap">{value}</pre>
    </div>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function EditingStep({ onDone }: { onDone: () => void }) {
  const [files, setFiles] = useState<{ agentsMd: string; mcpJson: string; command: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Set up your editing folder (optional)</DialogTitle>
        <DialogDescription>
          Edit on your computer with an AI agent (Claude Code, Codex…). This makes the folder&apos;s AGENTS.md (how to edit, upload each render as a new version, handle your comments and reply with the review link) and a .mcp.json that connects the agent to this app straight away.
        </DialogDescription>
      </DialogHeader>
      {!files ? (
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await act(() => request<{ agentsMd: string; mcpJson: string; command: string }>("/api/setup/editing", { method: "POST" }));
              setBusy(false);
              if (r) {
                setFiles(r);
                onDone();
              }
            }}
          >
            <FolderOpen /> {busy ? "Making…" : "Make the folder files"}
          </Button>
        </DialogFooter>
      ) : (
        <>
          <ol className="space-y-2 text-[14px]">
            <li className="flex gap-2">
              <span className="font-semibold text-muted-foreground">1.</span>
              <span>
                Open Terminal in the folder where you edit, for example <code className="rounded bg-raised px-1 text-[13px]">cd ~/Videos/edits</code>.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold text-muted-foreground">2.</span>
              <span>Paste the setup command. It writes AGENTS.md, .mcp.json and a one-line CLAUDE.md (so Claude Code reads AGENTS.md), and makes raw, assets, work and renders folders.</span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold text-muted-foreground">3.</span>
              <span>
                Start your agent there (for example <code className="rounded bg-raised px-1 text-[13px]">claude</code>), allow the content-machine server once, and ask: &quot;Edit raw/take1.mov into a 40-second short for &apos;My video&apos; and upload it.&quot;
              </span>
            </li>
          </ol>
          <p className="text-[12px] text-muted-foreground">.mcp.json holds a token for this folder only (Settings → Agents can revoke it). Keep it out of git; the command adds it to .gitignore.</p>
          <DialogFooter className="flex-wrap">
            <Button variant="secondary" size="sm" onClick={() => download("AGENTS.md", files.agentsMd)}>
              <Download /> AGENTS.md
            </Button>
            <Button variant="secondary" size="sm" onClick={() => download(".mcp.json", files.mcpJson)}>
              <Download /> .mcp.json
            </Button>
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(files.command).catch(() => toast.error("Couldn't copy"));
                setCopied(true);
              }}
            >
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy setup command"}
            </Button>
          </DialogFooter>
        </>
      )}
    </>
  );
}
