import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, cookieOptions, createSession, passwordless } from "@/lib/server/auth";
import { api } from "@/lib/server/api";

// Without a password, opening the app signs you straight in. Still a cookie
// session, so the usual protections against other websites keep working.
export const POST = api(async (req: NextRequest) => {
  if (!passwordless()) return NextResponse.json({ error: "This app has a password. Sign in with it." }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Open the app directly." }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https"));
  return res;
}, { public: true });
