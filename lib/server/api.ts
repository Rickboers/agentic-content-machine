import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { COOKIE, agentTokenValid, passwordless, sessionValid } from "./auth";
import { ensureJobs } from "./jobs";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what = "Not found") => new HttpError(404, what);

/** Only plain web links: no javascript:, data: or other schemes. */
export const isWebUrl = (u: string) => /^https?:\/\/[^\s]+$/i.test(u);
/** A page inside this app, like /videos/abc (never //other-site). */
export const isAppPath = (p: string) => /^\/(?![\/\\])[^\s]*$/.test(p);
export const bad = (message: string) => new HttpError(400, message);

/** Some changes are for the owner only, never an agent token. */
export function ownerOnly(who: Caller) {
  if (who !== "owner") throw new HttpError(403, "Only the owner can do this, from the app.");
}

export type Caller = "owner" | "agent";

/**
 * With no password (the owner's own computer), an agent on this same computer
 * may use MCP with just the address. Only for requests that are clearly not
 * from a web page: addressed to localhost (stops DNS-rebinding), with no
 * Origin or Sec-Fetch-Site header (browsers always send one) and a JSON body
 * (a website can't send that to another site without permission).
 */
export function localAgent(req: NextRequest) {
  if (!passwordless()) return false;
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) return false;
  if (req.headers.get("origin") || req.headers.get("sec-fetch-site")) return false;
  return (req.headers.get("content-type") ?? "").includes("application/json");
}

/** Who is calling: the signed-in owner (cookie) or an agent (bearer token). */
export function caller(req: NextRequest): Caller | null {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return agentTokenValid(auth.slice(7).trim()) ? "agent" : null;
  if (!sessionValid(req.cookies.get(COOKIE)?.value)) return null;
  // A cookie only counts for changes made from this app's own pages. Browsers
  // say where a request came from; proxies (Tailscale, Cloudflare) may rewrite
  // Host, so the browser's own Sec-Fetch-Site is checked first.
  if (req.method !== "GET" && req.method !== "HEAD") {
    const site = req.headers.get("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") return null;
    if (!site) {
      const origin = req.headers.get("origin");
      if (origin) {
        const hosts = [req.headers.get("x-forwarded-host"), req.headers.get("host"), process.env.APP_URL ? new URL(process.env.APP_URL).host : null];
        if (!hosts.includes(new URL(origin).host)) return null;
      }
    }
  }
  return "owner";
}

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (req: NextRequest, ctx: { params: P; who: Caller }) => Promise<unknown> | unknown;

/** Wraps a route: checks sign-in, turns thrown errors into JSON, returns JSON. */
export function api<P = Record<string, string>>(handler: Handler<P>, opts: { public?: boolean } = {}) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    ensureJobs();
    try {
      const who = caller(req);
      if (!who && !opts.public) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
      const result = await handler(req, { params: await ctx.params, who: who ?? "owner" });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError)
        return NextResponse.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
      console.error("[acm] request failed", req.method, req.nextUrl.pathname, e);
      return NextResponse.json({ error: e instanceof Error ? e.message : "Something went wrong." }, { status: 500 });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw bad("Send a JSON body.");
  }
}

/** The address people open the app at, for links in notifications and agent replies. */
export function appUrl(req?: NextRequest) {
  const env = process.env.APP_URL?.replace(/\/$/, "");
  if (env) return env;
  if (!req) return "http://localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  return `${proto}://${host}`;
}
