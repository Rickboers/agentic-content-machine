import { NextResponse, type NextRequest } from "next/server";
import { allowAttempt, checkPassword, setSessionCookie } from "@/lib/server/auth";
import { api, body } from "@/lib/server/api";

export const POST = api(async (req: NextRequest) => {
  if (!allowAttempt(req.headers.get("x-forwarded-for") ?? "local"))
    return NextResponse.json({ error: "Too many tries. Wait 15 minutes." }, { status: 429 });
  const { password } = await body<{ password?: string }>(req);
  if (!password || !checkPassword(password)) return NextResponse.json({ error: "That password isn't right." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  return setSessionCookie(req, res);
}, { public: true });
