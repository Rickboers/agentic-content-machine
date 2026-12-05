// Is there a newer version on GitHub, and can this install update itself?
// The version is package.json's; the latest is read from the repository's
// main branch (set UPDATE_REPO to follow a fork).
import pkg from "@/package.json";
import { internal } from "./settings";

export const currentVersion = (pkg as { version: string }).version;
const REPO = () => process.env.UPDATE_REPO || "Rickboers/agentic-content-machine";

/** 1.2.10 > 1.2.9 */
export function newer(a: string, b: string) {
  const pa = a.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const pb = b.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  }
  return false;
}

/** How this install updates: "git" (npm start in a clone: one button), "docker", or "manual". */
export const updateMode = () => (process.env.ACM_SUPERVISED === "git" ? "git" : process.env.ACM_RUNTIME === "docker" ? "docker" : "manual");

export type UpdateStatus = { current: string; latest: string | null; available: boolean; mode: "git" | "docker" | "manual"; checkedAt: number | null; error?: string; repo: string };

export async function checkForUpdate(force = false): Promise<UpdateStatus> {
  const cached = internal.get<{ latest: string | null; checkedAt: number; error?: string }>("update");
  const fresh = cached && Date.now() - cached.checkedAt < 6 * 3600 * 1000;
  let latest = cached?.latest ?? null;
  let error = cached?.error;
  let checkedAt = cached?.checkedAt ?? null;
  if (force || !fresh) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${REPO()}/main/package.json`, { signal: AbortSignal.timeout(10000), cache: "no-store" });
      if (!res.ok) throw Error(res.status === 404 ? "Couldn't see the repository (is it private?)." : `GitHub answered ${res.status}.`);
      latest = String(((await res.json()) as { version?: string }).version ?? "") || null;
      error = undefined;
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't reach GitHub.";
    }
    checkedAt = Date.now();
    internal.set("update", { latest, checkedAt, error });
  }
  return { current: currentVersion, latest, available: !!latest && newer(latest, currentVersion), mode: updateMode(), checkedAt, error, repo: REPO() };
}
