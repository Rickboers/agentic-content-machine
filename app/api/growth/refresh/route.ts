import { api, HttpError } from "@/lib/server/api";
import { checkAccount, listAccounts } from "@/lib/server/growth";

let last = 0;
export const POST = api(async () => {
  if (Date.now() - last < 60_000) throw new HttpError(429, "Checked a moment ago. Try again in a minute.");
  last = Date.now();
  const errors: string[] = [];
  for (const a of listAccounts()) await checkAccount(a.id).catch((e) => errors.push(`${a.platform}: ${(e as Error).message}`));
  return { errors };
});
