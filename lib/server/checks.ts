// "Is everything set up and working?" One answer for the Settings page, the
// MCP get_setup_status tool and agents doing the setup. Provider checks are
// account calls that read no posts.
import { s3Config, storageKind, testS3 } from "./storage";
import { secret, secretSource } from "./settings";
import { setupSteps } from "./overview";
import { pushDeviceCount } from "./notify";
import { agentTokenInfo } from "./auth";

export type Check = { name: string; ok: boolean | null; detail: string; fix?: string };

async function tikhub(): Promise<Check> {
  const key = secret("tikhub");
  if (!key) return { name: "TikHub", ok: false, detail: "No key yet.", fix: "Create an API key at tikhub.io and save it (Settings → Data sources, TIKHUB_API_KEY, or the save_api_key tool)." };
  try {
    const res = await fetch("https://api.tikhub.io/api/v1/tikhub/user/get_user_info", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
    if (res.status === 401 || res.status === 403) return { name: "TikHub", ok: false, detail: "The key was rejected.", fix: "Make a new key in the TikHub dashboard and save it again." };
    const body = (await res.json().catch(() => ({}))) as { user_data?: { balance?: number; free_credit?: number } };
    const balance = (body.user_data?.balance ?? 0) + (body.user_data?.free_credit ?? 0);
    return {
      name: "TikHub",
      ok: balance > 0,
      detail: `Key works. Balance $${balance.toFixed(2)}.`,
      fix: balance > 0 ? undefined : "Top up the TikHub balance; checks fail without credit.",
    };
  } catch {
    return { name: "TikHub", ok: null, detail: "Couldn't reach TikHub to check." };
  }
}

async function youtube(): Promise<Check> {
  const key = secret("youtube");
  if (!key) return { name: "YouTube key (optional)", ok: null, detail: "Not set. TikHub covers YouTube; this free key adds Shorts dates, likes and comments." };
  const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=@YouTube&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!res) return { name: "YouTube key (optional)", ok: null, detail: "Couldn't reach Google to check." };
  return res.ok
    ? { name: "YouTube key (optional)", ok: true, detail: "Key works." }
    : { name: "YouTube key (optional)", ok: false, detail: `Google refused the key (${res.status}).`, fix: "Enable YouTube Data API v3 for the key's Google Cloud project, or make a new key." };
}

async function anthropic(): Promise<Check> {
  const key = secret("anthropic");
  if (!key) return { name: "Anthropic key (optional)", ok: null, detail: "Not set. Only needed for built-in ideas and Draft with AI." };
  const res = await fetch("https://api.anthropic.com/v1/models?limit=1", {
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!res) return { name: "Anthropic key (optional)", ok: null, detail: "Couldn't reach Anthropic to check." };
  return res.ok
    ? { name: "Anthropic key (optional)", ok: true, detail: "Key works." }
    : { name: "Anthropic key (optional)", ok: false, detail: `Anthropic refused the key (${res.status}).`, fix: "Make a new key at console.anthropic.com." };
}

async function storage(): Promise<Check> {
  const c = s3Config();
  if (!c)
    return {
      name: "Storage",
      ok: null,
      detail: "Edits are kept on this machine's disk.",
      fix: "Recommended for editing: a Cloudflare R2 bucket (see SETUP.md), so big edit files and agent uploads don't fill the disk.",
    };
  try {
    await testS3(c);
    return { name: "Storage", ok: true, detail: `Bucket "${c.bucket}" works (read, write, delete).` };
  } catch (e) {
    return { name: "Storage", ok: false, detail: (e as Error).message, fix: "Check the endpoint, bucket name and the token's Object Read & Write permission." };
  }
}

export async function runChecks() {
  const [t, y, a, s] = await Promise.all([tikhub(), youtube(), anthropic(), storage()]);
  const steps = setupSteps();
  return {
    steps,
    checks: [t, y, a, s],
    storage: storageKind(),
    keys: { tikhub: secretSource("tikhub"), youtube: secretSource("youtube"), anthropic: secretSource("anthropic") },
    pushDevices: pushDeviceCount(),
    agentToken: !!agentTokenInfo(),
    next: [
      !steps.goal && "Set the posting goal (update_settings, or Home → Get set up).",
      !steps.data && "Save a TikHub key.",
      !steps.accounts && "Add the owner's own accounts for Growth (set_own_account).",
      !steps.creators && "Follow 5 to 20 creators in the owner's niche (follow_creator).",
      !steps.notifications && "The owner turns on notifications on their phone (Settings → Notifications; on iPhone after Add to Home Screen).",
      s.ok === null && "Optional, recommended for editing: set up a Cloudflare R2 bucket (SETUP.md).",
    ].filter(Boolean) as string[],
  };
}
