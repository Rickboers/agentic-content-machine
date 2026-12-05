import { z } from "zod";
import { after } from "next/server";
import { api, body, ownerOnly } from "@/lib/server/api";
import { checkAccount, listAccounts, removeAccount, setAccount } from "@/lib/server/growth";

const platform = z.enum(["instagram", "tiktok", "youtube", "x"]);
export const GET = api(() => listAccounts());
export const POST = api(async (req) => {
  const a = z.object({ platform, profile: z.string().min(1).max(300) }).parse(await body(req));
  const id = setAccount(a.platform, a.profile);
  after(() => checkAccount(id).catch(() => null));
  return listAccounts();
});
export const DELETE = api(async (req, { who }) => {
  ownerOnly(who);
  removeAccount(platform.parse(req.nextUrl.searchParams.get("platform")));
  return listAccounts();
});
