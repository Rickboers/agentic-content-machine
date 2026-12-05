import { NextResponse, type NextRequest } from "next/server";

// Pages are static shells that load their data from the API, which checks the
// session on every request. This only sends visitors without a session cookie
// to sign in, so pages can be prefetched and open instantly.
export function proxy(req: NextRequest) {
  const session = req.cookies.get("acm_session")?.value;
  if (!session) return NextResponse.redirect(new URL("/login", req.url));
  // Renew the cookie on every visit, so a device you use never gets signed out.
  const res = NextResponse.next();
  res.cookies.set("acm_session", session, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: 400 * 24 * 3600,
  });
  return res;
}

export const config = {
  matcher: ["/((?!api|login|_next|sw\\.js|manifest\\.webmanifest|icon|apple-icon|.*\\.(?:png|svg|ico|webmanifest)$).*)"],
};
