import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, allowAttempt, checkPassword, cookieOptions, createSession } from "@/lib/server/auth";
import { api, body } from "@/lib/server/api";

export const POST = api(async (req: NextRequest) => {
  if (!allowAttempt(req.headers.get("x-forwarded-for") ?? "local"))
    return NextResponse.json({ error: "Too many tries. Wait 15 minutes." }, { status: 429 });
  const { password } = await body<{ password?: string }>(req);
  if (!password || !checkPassword(password)) return NextResponse.json({ error: "That password isn't right." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https"));
  return res;
}, { public: true });
