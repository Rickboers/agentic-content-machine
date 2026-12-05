import { get, run } from "./db";
import type { Settings } from "@/lib/types";

export const DEFAULT_SETTINGS: Settings = {
  creatorName: "",
  niche: "",
  timezone: process.env.TZ || "UTC",
  dayStartHour: 4,
  goals: { shortsPerDay: 1, longPerWeek: 1 },
  checkins: ["12:00", "20:00"],
  notify: { checkins: true, outliers: true, growth: true, stuck: true, ideas: true },
  feedRefreshHours: 12,
  growthHour: 9,
  ideas: { enabled: true, hour: 8 },
  onboardingDismissed: false,
};

function readJson<T>(key: string): T | undefined {
  const row = get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  if (!row) return undefined;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return undefined;
  }
}
function writeJson(key: string, value: unknown) {
  run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    JSON.stringify(value),
  );
}

export function getSettings(): Settings {
  const saved = readJson<Partial<Settings>>("app") ?? {};
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    goals: { ...DEFAULT_SETTINGS.goals, ...saved.goals },
    notify: { ...DEFAULT_SETTINGS.notify, ...saved.notify },
    ideas: { ...DEFAULT_SETTINGS.ideas, ...saved.ideas },
  };
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const current = getSettings();
  const next: Settings = {
    ...current,
    ...patch,
    goals: { ...current.goals, ...patch.goals },
    notify: { ...current.notify, ...patch.notify },
    ideas: { ...current.ideas, ...patch.ideas },
  };
  writeJson("app", next);
  return next;
}

/** Internal values that never leave the server: password hash, VAPID keys, tokens. */
export const internal = {
  get: <T>(key: string) => readJson<T>(`internal.${key}`),
  set: (key: string, value: unknown) => writeJson(`internal.${key}`, value),
  delete: (key: string) => run("DELETE FROM settings WHERE key = ?", `internal.${key}`),
};

// API keys. An environment variable always wins over one saved in Settings.
export const SECRETS = {
  tikhub: "TIKHUB_API_KEY",
  youtube: "YOUTUBE_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
} as const;
export type SecretName = keyof typeof SECRETS;

export function secret(name: SecretName): string | undefined {
  const env = process.env[SECRETS[name]];
  if (env && env.trim()) return env.trim();
  const saved = internal.get<string>(`secret.${name}`);
  return saved && saved.trim() ? saved.trim() : undefined;
}
export function secretSource(name: SecretName): "env" | "saved" | null {
  if (process.env[SECRETS[name]]?.trim()) return "env";
  return internal.get<string>(`secret.${name}`) ? "saved" : null;
}
export function setSecret(name: SecretName, value: string | null) {
  if (value && value.trim()) internal.set(`secret.${name}`, value.trim());
  else internal.delete(`secret.${name}`);
}
