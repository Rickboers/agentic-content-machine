import { z } from "zod";
import { NextResponse } from "next/server";
import { api, body } from "@/lib/server/api";
import { COOKIE, checkPassword, cookieOptions, createSession, endAllSessions, passwordless, setPassword, skipPassword } from "@/lib/server/auth";
import { internal } from "@/lib/server/settings";

// Set, change or remove the password. Any change signs out every other device.
export const POST = api(async (req, { who }) => {
  if (who !== "owner") return NextResponse.json({ error: "Only the owner can change the password." }, { status: 403 });
  const p = z
    .object({ current: z.string().optional(), next: z.string().min(8, "Use at least 8 characters.").optional(), remove: z.boolean().optional() })
    .parse(await body(req));
  if (!passwordless() && !checkPassword(p.current ?? "")) return NextResponse.json({ error: "The current password isn't right." }, { status: 401 });
  if (p.remove) {
    if (process.env.SETUP_CODE?.trim()) return NextResponse.json({ error: "This app has a SETUP_CODE, so it needs a password." }, { status: 400 });
    internal.delete("password");
    skipPassword();
  } else if (p.next) setPassword(p.next);
  else return NextResponse.json({ error: "Give a new password." }, { status: 400 });
  endAllSessions();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https"));
  return res;
});
