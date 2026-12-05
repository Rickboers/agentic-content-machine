import { NextResponse } from "next/server";
import { api, ownerOnly } from "@/lib/server/api";
import { checkForUpdate, updateMode } from "@/lib/server/update";

export const GET = api(async (req, { who }) => {
  ownerOnly(who);
  return checkForUpdate(req.nextUrl.searchParams.get("check") === "1");
});

// One-button update, for installs started with `npm start` in a git clone:
// the app exits with code 75 and scripts/start.mjs pulls, builds and restarts it.
export const POST = api((_req, { who }) => {
  ownerOnly(who);
  if (updateMode() !== "git")
    return NextResponse.json({ error: "This install can't update itself. Run the update command instead." }, { status: 400 });
  setTimeout(() => process.exit(75), 300);
  return { ok: true, restarting: true };
});
