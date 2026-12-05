import { z } from "zod";
import { NextResponse } from "next/server";
import { api, body } from "@/lib/server/api";
import { COOKIE, checkPassword, cookieOptions, createSession, endAllSessions, setPassword } from "@/lib/server/auth";

// Changing the password signs out every other device.
export const POST = api(async (req, { who }) => {
  if (who !== "owner") return NextResponse.json({ error: "Only the owner can change the password." }, { status: 403 });
  const p = z.object({ current: z.string(), next: z.string().min(8, "Use at least 8 characters.") }).parse(await body(req));
  if (!checkPassword(p.current)) return NextResponse.json({ error: "The current password isn't right." }, { status: 401 });
  setPassword(p.next);
  endAllSessions();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https"));
  return res;
});
