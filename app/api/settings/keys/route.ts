import { z } from "zod";
import { api, bad, body } from "@/lib/server/api";
import { activeProvider, PROVIDERS, providerKeySource, providerLocked, setActiveProvider, setProviderKey } from "@/lib/server/providers";

// Pick the data provider and save or clear its key. Keys never come back out;
// only whether one is set. Agents may do this too, so they can do the setup.
const Keys = z.object({ provider: z.string().optional(), value: z.string().max(500).nullable().optional(), use: z.string().optional() });
export const POST = api(async (req) => {
  const k = Keys.parse(await body(req));
  if (k.use) {
    if (providerLocked()) throw bad("The provider is set with DATA_PROVIDER in the environment.");
    setActiveProvider(k.use);
  }
  if (k.value !== undefined) setProviderKey(k.provider ?? activeProvider().id, k.value);
  return { provider: activeProvider().id, keys: Object.fromEntries(PROVIDERS.map((p) => [p.id, providerKeySource(p)])) };
});
