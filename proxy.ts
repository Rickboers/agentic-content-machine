import { NextResponse, type NextRequest } from "next/server";

// Pages are static shells that load their data from the API, which checks the
// session on every request. This only sends visitors without a session cookie
// to sign in, so pages can be prefetched and open instantly.
export function proxy(req: NextRequest) {
  if (!req.cookies.get("acm_session")?.value) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|login|_next|sw\\.js|manifest\\.webmanifest|icon|apple-icon|.*\\.(?:png|svg|ico|webmanifest)$).*)"],
};
