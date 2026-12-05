import { z } from "zod";
import { api, bad, body } from "@/lib/server/api";
import { getSettings, updateSettings } from "@/lib/server/settings";
import { activeProvider, PROVIDERS, providerKeySource, providerLocked } from "@/lib/server/providers";
import { agentTokenInfo, passwordless } from "@/lib/server/auth";
import { storageKind } from "@/lib/server/storage";
import { jobStatus } from "@/lib/server/jobs";
import { isValidTimeZone } from "@/lib/time";

export const GET = api(() => ({
  settings: getSettings(),
  provider: {
    id: activeProvider().id,
    locked: providerLocked(),
    keySource: providerKeySource(),
    options: PROVIDERS.map((p) => ({ id: p.id, name: p.name, website: p.website, pricing: p.pricing, keyEnv: p.keyEnv, platforms: p.platforms })),
  },
  agentToken: agentTokenInfo() ? { hint: agentTokenInfo()!.hint, createdAt: agentTokenInfo()!.createdAt } : null,
  storage: storageKind(),
  passwordless: passwordless(),
  jobs: jobStatus(),
  version: process.env.npm_package_version ?? null,
}));

const time = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/);
const Patch = z.object({
  creatorName: z.string().max(100).optional(),
  niche: z.string().max(300).optional(),
  timezone: z.string().optional(),
  dayStartHour: z.number().int().min(0).max(12).optional(),
  goals: z.object({ shortsPerDay: z.number().int().min(0).max(20), longPerWeek: z.number().int().min(0).max(20) }).partial().optional(),
  checkins: z.array(time).max(4).optional(),
  notify: z.object({ checkins: z.boolean(), outliers: z.boolean(), growth: z.boolean(), stuck: z.boolean() }).partial().optional(),
  feedRefreshHours: z.number().int().min(2).max(72).optional(),
  growthHour: z.number().int().min(0).max(23).optional(),
  onboardingDismissed: z.boolean().optional(),
});
export const PATCH = api(async (req) => {
  const p = Patch.parse(await body(req));
  if (p.timezone && !isValidTimeZone(p.timezone)) throw bad("Unknown time zone.");
  return updateSettings(p as never);
});
