import { get, run } from "./db";
import type { Settings } from "@/lib/types";

export const DEFAULT_SETTINGS: Settings = {
  creatorName: "",
  niche: "",
  timezone: process.env.TZ || "UTC",
  dayStartHour: 4,
  goals: { shortsPerDay: 1, longPerWeek: 1 },
  checkins: ["12:00", "20:00"],
  notify: { checkins: true, outliers: true, growth: true, stuck: true },
  feedRefreshHours: 12,
  growthHour: 9,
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
  };
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const current = getSettings();
  const next: Settings = {
    ...current,
    ...patch,
    goals: { ...current.goals, ...patch.goals },
    notify: { ...current.notify, ...patch.notify },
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
