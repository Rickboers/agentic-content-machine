import { api, HttpError } from "@/lib/server/api";
import { listCreators, newOutliers, refreshCreator } from "@/lib/server/feed";

let last = 0;
// Check every creator now. Once a minute at most, since each check costs a little.
export const POST = api(async () => {
  if (Date.now() - last < 60_000) throw new HttpError(429, "Checked a moment ago. Try again in a minute.");
  last = Date.now();
  const creators = listCreators();
  let added = 0;
  const errors: string[] = [];
  for (const c of creators) {
    try {
      added += (await refreshCreator(c.id)).added;
    } catch (e) {
      errors.push(`@${c.handle}: ${(e as Error).message}`);
    }
  }
  newOutliers();
  return { checked: creators.length, added, errors };
});
