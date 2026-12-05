// "Is everything set up and working?" One answer for the Settings page, the
// MCP get_setup_status tool and agents doing the setup. The data provider check
// is an account call that reads no posts.
import { s3Config, storageKind, testS3 } from "./storage";
import { activeProvider, checkProvider, PROVIDERS, providerKeySource } from "./providers";
import { setupSteps } from "./overview";
import { pushDeviceCount } from "./notify";
import { agentTokenInfo } from "./auth";

export type Check = { name: string; ok: boolean | null; detail: string; fix?: string };

async function storage(): Promise<Check> {
  const c = s3Config();
  if (!c)
    return {
      name: "Storage",
      ok: null,
      detail: "Edits are kept on this machine's disk.",
      fix: "Fine on your own computer. On a server with little disk, a Cloudflare R2 bucket keeps big edit files off it (SETUP.md).",
    };
  try {
    await testS3(c);
    return { name: "Storage", ok: true, detail: `Bucket "${c.bucket}" works (read, write, delete).` };
  } catch (e) {
    return { name: "Storage", ok: false, detail: (e as Error).message, fix: "Check the endpoint, bucket name and the token's Object Read & Write permission." };
  }
}

export async function runChecks() {
  const [t, s] = await Promise.all([checkProvider(), storage()]);
  const steps = setupSteps();
  return {
    steps,
    checks: [t, s],
    storage: storageKind(),
    provider: { id: activeProvider().id, name: activeProvider().name, available: PROVIDERS.map((p) => p.id) },
    keys: Object.fromEntries(PROVIDERS.map((p) => [p.id, providerKeySource(p)])),
    pushDevices: pushDeviceCount(),
    agentToken: !!agentTokenInfo(),
    next: [
      !steps.goal && "Set the posting goal (update_settings, or Home → Get set up).",
      !steps.data && `Optional, for Feed and Growth: save a ${activeProvider().name} key (save_data_key).`,
      !steps.accounts && "Add the owner's own accounts for Growth (set_own_account).",
      !steps.creators && "Follow 5 to 20 creators in the owner's niche (follow_creator).",
      !steps.notifications && "The owner turns on notifications on their phone (Settings → Notifications; on iPhone after Add to Home Screen).",
    ].filter(Boolean) as string[],
  };
}
