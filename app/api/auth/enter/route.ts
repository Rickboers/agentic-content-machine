import { NextResponse, type NextRequest } from "next/server";
import { passwordless, setSessionCookie } from "@/lib/server/auth";
import { api } from "@/lib/server/api";

// Without a password, opening the app signs you straight in. Still a cookie
// session, so the usual protections against other websites keep working.
export const POST = api(async (req: NextRequest) => {
  if (!passwordless()) return NextResponse.json({ error: "This app has a password. Sign in with it." }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Open the app directly." }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  return setSessionCookie(req, res);
}, { public: true });
