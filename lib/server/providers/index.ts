// Which social data provider the app uses, and its key. To add one, see
// docs/providers.md: write a file like _template.ts and list it below.
import type { Platform } from "@/lib/types";
import { internal } from "../settings";
import { tikhub } from "./tikhub";
import type { ProviderAccount, SocialProvider } from "./types";

export const PROVIDERS: SocialProvider[] = [tikhub];

/** The provider in use: DATA_PROVIDER in the environment, else the one picked in Settings, else TikHub. */
export function activeProvider(): SocialProvider {
  const id = process.env.DATA_PROVIDER?.trim() || internal.get<string>("dataProvider") || "tikhub";
  return PROVIDERS.find((p) => p.id === id) ?? tikhub;
}
export const providerLocked = () => !!process.env.DATA_PROVIDER?.trim();

export function setActiveProvider(id: string) {
  if (!PROVIDERS.some((p) => p.id === id)) throw Error(`Unknown provider ${id}.`);
  internal.set("dataProvider", id);
}

/** A provider's key. The environment variable always wins over one saved in Settings. */
export function providerKey(p: SocialProvider = activeProvider()): string | undefined {
  const env = process.env[p.keyEnv]?.trim();
  if (env) return env;
  return internal.get<string>(`secret.${p.id}`)?.trim() || undefined;
}
export function providerKeySource(p: SocialProvider = activeProvider()): "env" | "saved" | null {
  if (process.env[p.keyEnv]?.trim()) return "env";
  return internal.get<string>(`secret.${p.id}`) ? "saved" : null;
}
export function setProviderKey(id: string, value: string | null) {
  if (!PROVIDERS.some((p) => p.id === id)) throw Error(`Unknown provider ${id}.`);
  if (value?.trim()) internal.set(`secret.${id}`, value.trim());
  else internal.delete(`secret.${id}`);
}

/** Is there a provider with a key, ready to read? */
export const dataReady = () => !!providerKey();
export const canRead = (platform: Platform) => dataReady() && activeProvider().platforms.includes(platform);

function ready(a: ProviderAccount) {
  const p = activeProvider();
  const key = providerKey(p);
  if (!key) throw Error(`Add a ${p.name} key in Settings to read social accounts.`);
  if (!p.platforms.includes(a.platform)) throw Error(`${p.name} can't read ${a.platform}.`);
  return { p, key };
}
export async function readPosts(a: ProviderAccount) {
  const { p, key } = ready(a);
  return p.fetchPosts(a, key);
}
export async function readProfile(a: ProviderAccount) {
  const { p, key } = ready(a);
  return p.fetchProfile(a, key);
}
export async function checkProvider() {
  const p = activeProvider();
  const key = providerKey(p);
  if (!key) return { name: p.name, ok: false, detail: "No key yet.", fix: `Create an API key at ${p.website} and save it (Settings → Data source, ${p.keyEnv}, or the save_data_key tool).` };
  return { name: p.name, ...(await p.check(key)) };
}
