"use client";
import { Check, Copy, Download, KeyRound, LogOut, Plus, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/app-shell";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { act, clearSavedData, request, useApi } from "@/lib/client";
import { relative } from "@/lib/format";
import { disablePush, enablePush, pushEnabledHere, pushSupport } from "@/lib/push-client";
import type { Settings as S } from "@/lib/types";
import { cn } from "@/lib/utils";

type Data = {
  settings: S;
  provider: {
    id: string;
    locked: boolean;
    keySource: "env" | "saved" | null;
    options: { id: string; name: string; website: string; pricing: string; keyEnv: string; platforms: string[] }[];
  };
  agentTokens: { id: string; name: string; hint: string; createdAt: number }[];
  storage: "local" | "s3";
  passwordless: boolean;
  jobs: { name: string; last_run_at: number | null; last_error: string | null }[];
};

export function Settings() {
  const { data, mutate } = useApi<Data>("/api/settings");
  const [zones, setZones] = useState(false);
  if (!data) return <div className="py-20" />;
  const s = data.settings;
  const patch = async (p: Partial<S>) => {
    mutate({ ...data, settings: { ...s, ...p, goals: { ...s.goals, ...p.goals }, notify: { ...s.notify, ...p.notify } } }, { revalidate: false });
    await act(() => request("/api/settings", { method: "PATCH", body: p }));
    mutate();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" />
      <Group id="goals" title="Posting goal" foot="The bar at the top and your check-ins count against these. A day starts at the hour you pick, so late-night posts count for that evening.">
        <Stepper label="Shorts a day" value={s.goals.shortsPerDay} onChange={(n) => patch({ goals: { ...s.goals, shortsPerDay: n } })} />
        <Stepper label="Long videos a week" value={s.goals.longPerWeek} onChange={(n) => patch({ goals: { ...s.goals, longPerWeek: n } })} />
        <Row label="Day starts at">
          <Select value={String(s.dayStartHour)} onValueChange={(v) => patch({ dayStartHour: Number(v) })}>
            <SelectTrigger className="w-28" aria-label="Day starts at">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 9 }, (_, h) => (
                <SelectItem key={h} value={String(h)}>
                  {h === 0 ? "Midnight" : `${h}:00 am`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <TextRow label="Time zone" value={s.timezone} onSave={(timezone) => patch({ timezone })} list="timezones" onFocus={() => setZones(true)} />
        {/* Hundreds of zones: only listed once the field is used. */}
        {zones && (
          <datalist id="timezones">
            {("supportedValuesOf" in Intl ? (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone") : []).map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        )}
      </Group>

      <Group title="About you" foot="Used by the AI for ideas and scripts.">
        <TextRow label="Name" value={s.creatorName} onSave={(creatorName) => patch({ creatorName })} placeholder="Optional" />
        <TextRow label="Niche" value={s.niche} onSave={(niche) => patch({ niche })} placeholder="e.g. AI tools for small businesses" />
      </Group>

      <Group
        id="keys"
        title="Data source"
        foot="Reads public posts and numbers for Feed and Growth. The key is stored on your server only; one set in .env always wins. Use another provider by adding it (docs/providers.md, an AI agent can do it)."
      >
        {data.provider.options.length > 1 && (
          <Row label="Provider">
            <Select
              value={data.provider.id}
              disabled={data.provider.locked}
              onValueChange={async (use) => {
                await act(() => request("/api/settings/keys", { body: { use } }));
                mutate();
              }}
            >
              <SelectTrigger className="w-40" aria-label="Provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.provider.options.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
        )}
        {(() => {
          const p = data.provider.options.find((o) => o.id === data.provider.id)!;
          return <KeyRow name={p.id} label={p.name} hint={`${p.platforms.length === 4 ? "Instagram, TikTok, YouTube, X" : p.platforms.join(", ")}. ${p.pricing[0].toUpperCase()}${p.pricing.slice(1)}.`} state={data.provider.keySource} onChange={() => mutate()} />;
        })()}
        <Row label="Check Feed every">
          <Select value={String(s.feedRefreshHours)} onValueChange={(v) => patch({ feedRefreshHours: Number(v) })}>
            <SelectTrigger className="w-28" aria-label="Feed refresh">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[4, 6, 12, 24].map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {h} hours
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <HourRow label="Check your accounts at" value={s.growthHour} onChange={(growthHour) => patch({ growthHour })} />
      </Group>

      <StorageGroup />
      <ChecksGroup />

      <NotificationsGroup settings={s} patch={patch} />
      <AgentsGroup tokens={data.agentTokens} onChange={() => mutate()} />
      <UpdatesGroup />
      <AppearanceGroup />
      <SecurityGroup passwordless={data.passwordless} onChange={() => mutate()} />

      <Group id="data" title="Data" foot={`Media is stored ${data.storage === "s3" ? "in your S3/R2 bucket" : "on the server's data volume"}. The backup holds the database (everything except media files).`}>
        <Row label="Backup">
          <Button size="sm" variant="secondary" asChild>
            <a href="/api/backup">
              <Download /> Download
            </a>
          </Button>
        </Row>
        {data.jobs.map((j) => (
          <Row key={j.name} label={<span className="capitalize">{j.name}</span>}>
            <span className={cn("max-w-[60%] truncate text-right text-[13px]", j.last_error ? "text-destructive" : "text-muted-foreground")} title={j.last_error ?? undefined}>
              {j.last_error ?? `Ran ${relative(j.last_run_at)}`}
            </span>
          </Row>
        ))}
      </Group>
    </div>
  );
}

function Group({ id, title, foot, children }: { id?: string; title: string; foot?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-8 scroll-mt-20">
      <h2 className="section-title">{title}</h2>
      <div className="group-list">{children}</div>
      {foot && <p className="px-4 pt-2 text-[13px] text-muted-foreground">{foot}</p>}
    </section>
  );
}

function Row({ label, children }: { label: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="group-row justify-between">
      <span className="text-[15px]">{label}</span>
      {children}
    </div>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-1 rounded-[10px] bg-secondary p-0.5">
        <button className="h-8 w-10 rounded-[8px] text-[18px] hover:bg-card disabled:opacity-40" disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}>
          −
        </button>
        <span className="w-7 text-center text-[15px] font-semibold tabular">{value}</span>
        <button className="h-8 w-10 rounded-[8px] text-[18px] hover:bg-card disabled:opacity-40" disabled={value >= 20} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}>
          +
        </button>
      </div>
    </Row>
  );
}

function HourRow({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <Row label={label}>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="w-28" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: 24 }, (_, h) => (
            <SelectItem key={h} value={String(h)}>
              {String(h).padStart(2, "0")}:00
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Row>
  );
}

function TextRow({ label, value, onSave, placeholder, list, onFocus }: { label: string; value: string; onSave: (v: string) => void; placeholder?: string; list?: string; onFocus?: () => void }) {
  const [draft, setV] = useState<string | null>(null);
  const v = draft ?? value;
  return (
    <div className="group-row">
      <span className="shrink-0 text-[15px]">{label}</span>
      <Input
        value={v}
        list={list}
        onFocus={onFocus}
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (v !== value) onSave(v.trim());
          setV(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="h-9 flex-1 bg-transparent text-right"
        aria-label={label}
      />
    </div>
  );
}

function StorageGroup() {
  const { data, mutate } = useApi<{ source: "env" | "saved" | null; endpoint?: string; bucket?: string }>("/api/settings/storage");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ endpoint: "", bucket: "", accessKeyId: "", secretAccessKey: "" });
  const [busy, setBusy] = useState(false);
  return (
    <Group
      id="storage"
      title="Storage"
      foot="Edit versions are saved on this machine and play right here; agents upload to it too. A Cloudflare R2 bucket is optional, worth it on a server with little disk (free tier, no download fees). Files saved before keep working."
    >
      <Row label={data?.source ? `Bucket "${data.bucket}"` : "This machine's disk"}>
        {data?.source === "env" ? (
          <span className="text-[13px] text-muted-foreground">Set in .env</span>
        ) : data?.source === "saved" ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (!confirm("Go back to keeping new files on disk? Files already in the bucket stop showing.")) return;
              await act(() => request("/api/settings/storage", { method: "DELETE" }));
              mutate();
            }}
          >
            Use disk
          </Button>
        ) : (
          <Button size="sm" variant="ghost" className="text-primary" onClick={() => setOpen((o) => !o)}>
            Set up R2
          </Button>
        )}
      </Row>
      {open && !data?.source && (
        <form
          className="space-y-2 px-4 py-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const ok = await act(() => request("/api/settings/storage", { body: f }), "Bucket works and is in use");
            setBusy(false);
            if (ok) {
              setOpen(false);
              mutate();
            }
          }}
        >
          <p className="text-[13px] text-muted-foreground">
            In Cloudflare: R2 → Create bucket, then Manage API tokens → Create a token with Object Read &amp; Write on that bucket. Paste what it shows.
          </p>
          <Input placeholder="Endpoint: https://<account id>.r2.cloudflarestorage.com" value={f.endpoint} onChange={(e) => setF({ ...f, endpoint: e.target.value.trim() })} />
          <Input placeholder="Bucket name" value={f.bucket} onChange={(e) => setF({ ...f, bucket: e.target.value.trim() })} />
          <Input placeholder="Access Key ID" value={f.accessKeyId} onChange={(e) => setF({ ...f, accessKeyId: e.target.value.trim() })} autoComplete="off" />
          <Input type="password" placeholder="Secret Access Key" value={f.secretAccessKey} onChange={(e) => setF({ ...f, secretAccessKey: e.target.value.trim() })} autoComplete="off" />
          <Button size="sm" type="submit" disabled={busy || !f.endpoint || !f.bucket || !f.accessKeyId || !f.secretAccessKey}>
            {busy ? "Testing…" : "Test and save"}
          </Button>
        </form>
      )}
    </Group>
  );
}

function ChecksGroup() {
  const [result, setResult] = useState<{ checks: { name: string; ok: boolean | null; detail: string; fix?: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Group title="Connections" foot="Checks the TikHub key and the bucket for real. It reads no posts, so it costs nothing.">
      <Row label="Check everything works">
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setResult((await act(() => request("/api/setup/check"))) as typeof result);
            setBusy(false);
          }}
        >
          {busy ? "Checking…" : "Check"}
        </Button>
      </Row>
      {result?.checks.map((c) => (
        <div key={c.name} className="group-row items-start">
          <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", c.ok === true ? "bg-success" : c.ok === false ? "bg-destructive" : "bg-tertiary")} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px]">{c.name}</p>
            <p className="text-[13px] text-muted-foreground">{c.detail}</p>
            {c.fix && c.ok !== true && <p className="text-[13px] text-muted-foreground">{c.fix}</p>}
          </div>
        </div>
      ))}
    </Group>
  );
}

function KeyRow({ name, label, hint, state, onChange }: { name: string; label: string; hint: string; state: "env" | "saved" | null; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  return (
    <div className="group-row flex-wrap">
      <KeyRound className="size-4 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px]">{label}</p>
        <p className="text-[12px] text-muted-foreground">{hint}</p>
      </div>
      {state === "env" ? (
        <span className="text-[13px] text-muted-foreground">Set in .env</span>
      ) : editing ? (
        <form
          className="flex w-full gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await act(() => request("/api/settings/keys", { body: { provider: name, value } }), "Saved");
            setEditing(false);
            setValue("");
            onChange();
          }}
        >
          <Input type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Paste key" autoFocus autoComplete="off" className="h-9" />
          <Button size="sm" type="submit" disabled={!value.trim()}>
            Save
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-1">
          {state === "saved" && <Check className="size-4 text-success" />}
          <Button size="sm" variant="ghost" className="text-primary" onClick={() => setEditing(true)}>
            {state ? "Change" : "Add"}
          </Button>
          {state === "saved" && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${label}`}
              onClick={async () => {
                if (!confirm(`Remove the ${label} key?`)) return;
                await act(() => request("/api/settings/keys", { body: { provider: name, value: null } }));
                onChange();
              }}
            >
              <X />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationsGroup({ settings, patch }: { settings: S; patch: (p: Partial<S>) => Promise<void> }) {
  const [here, setHere] = useState<boolean | null>(null);
  const support = pushSupport();
  useEffect(() => {
    pushEnabledHere().then(setHere);
  }, []);
  const kinds: [keyof S["notify"], string][] = [
    ["checkins", "Check-ins when behind on the goal"],
    ["outliers", "A post in Feed takes off"],
    ["growth", "Daily follower update"],
    ["stuck", "A video hasn't moved in a week"],
  ];
  const times = settings.checkins;
  return (
    <Group
      id="notifications"
      title="Notifications"
      foot={
        support === "needs-install"
          ? "On iPhone, add this app to your Home Screen first (Share → Add to Home Screen), then turn notifications on from there."
          : support === "insecure"
            ? "Push needs HTTPS. Open the app through Tailscale HTTPS or an SSH tunnel to localhost (see the README)."
            : "Turn on for each device. Check-ins only arrive when you're behind."
      }
    >
      <Row label="On this device">
        <Switch
          checked={!!here}
          disabled={support !== "ok" || here === null}
          onCheckedChange={async (on) => {
            const ok = await act(async () => {
              if (on) {
                await enablePush();
                await request("/api/push/test", { method: "POST" });
              } else await disablePush();
              return true;
            });
            if (ok) setHere(on);
          }}
        />
      </Row>
      {kinds.map(([k, label]) => (
        <Row key={k} label={label}>
          <Switch checked={settings.notify[k]} onCheckedChange={(on) => patch({ notify: { ...settings.notify, [k]: on } })} />
        </Row>
      ))}
      <div className="group-row flex-wrap">
        <span className="flex-1 text-[15px]">Check-in times</span>
        {times.map((t, i) => (
          <span key={i} className="flex items-center gap-0.5">
            <Input
              type="time"
              value={t}
              onChange={(e) => patch({ checkins: times.map((x, j) => (j === i ? e.target.value : x)) })}
              className="h-8 w-[104px]"
              aria-label="Check-in time"
            />
            <Button size="icon-xs" variant="ghost" aria-label="Remove time" onClick={() => patch({ checkins: times.filter((_, j) => j !== i) })}>
              <X />
            </Button>
          </span>
        ))}
        {times.length < 4 && (
          <Button size="icon-sm" variant="ghost" aria-label="Add time" onClick={() => patch({ checkins: [...times, "18:00"] })}>
            <Plus />
          </Button>
        )}
      </div>
    </Group>
  );
}

function AgentsGroup({ tokens, onChange }: { tokens: Data["agentTokens"]; onChange: () => void }) {
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);
  const [name, setName] = useState("");
  // Settings only renders in the browser (after its data loads), so window is there.
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const url = `${origin}/api/mcp`;
  const shown = fresh?.token ?? "<your token>";
  const claude = `claude mcp add --transport http content-machine ${url} --header "Authorization: Bearer ${shown}"`;
  const json = JSON.stringify({ mcpServers: { "content-machine": { type: "http", url, headers: { Authorization: `Bearer ${shown}` } } } }, null, 2);
  return (
    <Group
      id="agents"
      title="Agents (MCP)"
      foot="This is how AI works here: your own agent (Claude, ChatGPT, Cursor, Codex…) connects over MCP to come up with ideas, write scripts, answer comments and upload new edit versions. No API key needed. Make one token per agent or folder, so you can revoke each on its own. Tip: Home → Get set up → Set up your editing folder makes a folder that's already connected."
    >
      {tokens.map((t) => (
        <Row key={t.id} label={t.name}>
          <span className="flex items-center gap-1">
            <span className="text-[13px] text-muted-foreground">…{t.hint}, made {relative(t.createdAt)}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (!confirm(`Revoke "${t.name}"? Agents using it stop working until you give them a new one.`)) return;
                await act(() => request(`/api/settings/token?id=${t.id}`, { method: "DELETE" }));
                onChange();
              }}
            >
              Revoke
            </Button>
          </span>
        </Row>
      ))}
      <form
        className="group-row"
        onSubmit={async (e) => {
          e.preventDefault();
          const label = name.trim() || "Agent";
          if (tokens.some((t) => t.name === label) && !confirm(`Replace the "${label}" token? The old one stops working.`)) return;
          const r = await act(() => request<{ token: string }>("/api/settings/token", { body: { name: label } }));
          if (r) setFresh({ name: label, token: r.token });
          setName("");
          onChange();
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Claude Code on my Mac" className="h-9 flex-1" aria-label="Token name" />
        <Button size="sm" type="submit">
          Create token
        </Button>
      </form>
      {fresh && (
        <div className="space-y-1 px-4 py-3">
          <p className="text-[13px] font-medium text-warning">Copy it now. It won&apos;t be shown again.</p>
          <CopyField value={fresh.token} />
        </div>
      )}
      <div className="space-y-3 px-4 py-3">
        <div>
          <p className="mb-1 text-[13px] font-medium">Server URL</p>
          <CopyField value={url} />
        </div>
        <div>
          <p className="mb-1 text-[13px] font-medium">Claude Code</p>
          <CopyField value={claude} multiline />
        </div>
        <div>
          <p className="mb-1 text-[13px] font-medium">.mcp.json for a folder, or other clients (Cursor, Claude Desktop, Codex, VS Code…)</p>
          <CopyField value={json} multiline />
        </div>
      </div>
    </Group>
  );
}

function CopyField({ value, multiline }: { value: string; multiline?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative">
      <pre className={cn("rounded-xl bg-raised py-2.5 pr-11 pl-3 font-mono text-[12px] break-all whitespace-pre-wrap", !multiline && "truncate whitespace-nowrap")}>{value}</pre>
      <Button
        size="icon-sm"
        variant="ghost"
        className="absolute top-1 right-1"
        aria-label="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(value).catch(() => toast.error("Couldn't copy"));
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }}
      >
        {done ? <Check className="text-success" /> : <Copy />}
      </Button>
    </div>
  );
}

type UpdateStatus = { current: string; latest: string | null; available: boolean; mode: "git" | "docker" | "manual"; checkedAt: number | null; error?: string };

function UpdatesGroup() {
  const { data, mutate } = useApi<UpdateStatus>("/api/update");
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  if (!data) return null;
  const command =
    data.mode === "docker" ? "git pull && docker compose up -d --build" : "git pull && npm install && npm run build   # then restart: npm start";
  return (
    <Group
      id="updates"
      title="Updates"
      foot={
        data.error
          ? data.error
          : data.mode === "git"
            ? "Updating pulls the new version, builds it and restarts the app by itself (a few minutes). Your data stays."
            : "Run the command in the app's folder. Your data stays."
      }
    >
      <Row label="Version">
        <span className="flex items-center gap-2">
          <span className="text-[14px] tabular text-muted-foreground">{data.current}</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              await mutate(request<UpdateStatus>("/api/update?check=1"), { revalidate: false });
              setChecking(false);
            }}
          >
            {checking ? "Checking…" : "Check for updates"}
          </Button>
        </span>
      </Row>
      {data.latest && !data.available && !data.error && (
        <Row label="Up to date">
          <Check className="size-4 text-success" />
        </Row>
      )}
      {data.available && (
        <div className="space-y-2 px-4 py-3">
          <p className="text-[15px] font-medium">Version {data.latest} is available</p>
          {data.mode === "git" ? (
            <Button
              size="sm"
              disabled={updating}
              onClick={async () => {
                if (!confirm(`Update to ${data.latest}? The app restarts when it's done (a few minutes).`)) return;
                setUpdating(true);
                const ok = await act(() => request("/api/update", { method: "POST" }));
                if (!ok) return setUpdating(false);
                // Wait for the new version to come back up, then reload.
                const wait = async () => {
                  await new Promise((r) => setTimeout(r, 4000));
                  const s = await fetch("/api/update").then((r) => (r.ok ? (r.json() as Promise<UpdateStatus>) : null)).catch(() => null);
                  if (s && s.current !== data.current) return window.location.reload();
                  void wait();
                };
                void wait();
              }}
            >
              {updating ? "Updating… the app will come back by itself" : `Update to ${data.latest}`}
            </Button>
          ) : (
            <CopyField value={command} />
          )}
        </div>
      )}
    </Group>
  );
}

function AppearanceGroup() {
  const { theme, setTheme } = useTheme();
  return (
    <Group title="Appearance">
      <Row label="Theme">
        <Segmented
          size="sm"
          value={(theme as "system" | "light" | "dark") ?? "system"}
          onChange={setTheme}
          options={[
            { value: "system", label: "Auto" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </Row>
    </Group>
  );
}

function SecurityGroup({ passwordless, onChange }: { passwordless: boolean; onChange: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <Group
      id="security"
      title="Security"
      foot={
        passwordless
          ? "No password: fine on your own computer. Add one if anyone else can reach this app (a server, a shared network)."
          : "Changing the password signs out every other device."
      }
    >
      <form
        className="space-y-2 px-4 py-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await act(() => request("/api/settings/password", { body: { current, next } }), passwordless ? "Password added" : "Password changed");
          if (ok) {
            setCurrent("");
            setNext("");
            onChange();
          }
        }}
      >
        {!passwordless && <Input type="password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />}
        <Input type="password" placeholder="New password (8+ characters)" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        <Button size="sm" type="submit" disabled={(!passwordless && !current) || next.length < 8}>
          {passwordless ? "Add password" : "Change password"}
        </Button>
      </form>
      {!passwordless && (
        <Row label="Use without a password">
          <Button
            size="sm"
            variant="ghost"
            disabled={!current}
            title={current ? undefined : "Type your current password above first"}
            onClick={async () => {
              if (!confirm("Remove the password? Anyone who can reach this app can then open it. Only do this when it runs on your own computer.")) return;
              const ok = await act(() => request("/api/settings/password", { body: { current, remove: true } }), "Password removed");
              if (ok) {
                setCurrent("");
                onChange();
              }
            }}
          >
            Remove password
          </Button>
        </Row>
      )}
      {!passwordless && (
        <Row label="Sign out of this device">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await request("/api/auth/logout", { method: "POST" }).catch(() => null);
              clearSavedData();
              window.location.href = "/login";
            }}
          >
            <LogOut /> Sign out
          </Button>
        </Row>
      )}
    </Group>
  );
}
