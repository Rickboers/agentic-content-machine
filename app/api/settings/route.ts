import { z } from "zod";
import { api, bad, body, ownerOnly } from "@/lib/server/api";
import { getSettings, secretSource, updateSettings } from "@/lib/server/settings";
import { agentTokenInfo } from "@/lib/server/auth";
import { storageKind } from "@/lib/server/storage";
import { jobStatus } from "@/lib/server/jobs";
import { isValidTimeZone } from "@/lib/time";

export const GET = api(() => ({
  settings: getSettings(),
  keys: { tikhub: secretSource("tikhub"), youtube: secretSource("youtube"), anthropic: secretSource("anthropic") },
  agentToken: agentTokenInfo() ? { hint: agentTokenInfo()!.hint, createdAt: agentTokenInfo()!.createdAt } : null,
  storage: storageKind(),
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
  notify: z.object({ checkins: z.boolean(), outliers: z.boolean(), growth: z.boolean(), stuck: z.boolean(), ideas: z.boolean() }).partial().optional(),
  feedRefreshHours: z.number().int().min(2).max(72).optional(),
  growthHour: z.number().int().min(0).max(23).optional(),
  ideas: z.object({ enabled: z.boolean(), hour: z.number().int().min(0).max(23) }).partial().optional(),
  onboardingDismissed: z.boolean().optional(),
});
export const PATCH = api(async (req, { who }) => {
  ownerOnly(who);
  const p = Patch.parse(await body(req));
  if (p.timezone && !isValidTimeZone(p.timezone)) throw bad("Unknown time zone.");
  return updateSettings(p as never);
});
