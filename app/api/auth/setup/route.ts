import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, allowAttempt, cookieOptions, createSession, hasOwner, setPassword, skipPassword } from "@/lib/server/auth";
import { api, bad, body } from "@/lib/server/api";

// First run only: choose the owner password, or skip it for use on this
// computer only. After that this does nothing.
export const POST = api(async (req: NextRequest) => {
  if (hasOwner()) return NextResponse.json({ error: "Already set up. Sign in instead." }, { status: 409 });
  if (!allowAttempt(req.headers.get("x-forwarded-for") ?? "local")) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const { password, setupCode, skip } = await body<{ password?: string; setupCode?: string; skip?: boolean }>(req);
  const required = process.env.SETUP_CODE?.trim();
  if (required && setupCode?.trim() !== required) throw bad("The setup code doesn't match SETUP_CODE.");
  if (skip) {
    // A setup code means others could reach this app, so a password is a must.
    if (required) throw bad("This app has a SETUP_CODE, so it needs a password.");
    skipPassword();
  } else {
    if (!password || password.length < 8) throw bad("Use at least 8 characters.");
    setPassword(password);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https"));
  return res;
}, { public: true });
