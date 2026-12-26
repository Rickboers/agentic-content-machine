// One owner, one password. Sessions are random tokens kept as hashes, and
// agents use a separate bearer token made in Settings.
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { get, run } from "./db";
import { internal } from "./settings";

export const COOKIE = "acm_session";
// Once signed in, a device stays signed in until you sign out or change the
// password. Only a device unused for a whole year is signed out.
const IDLE_MS = 365 * 24 * 3600 * 1000;
/** Browsers keep a cookie at most about 400 days; proxy.ts renews it on use. */
export const COOKIE_DAYS = 400;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const token = () => crypto.randomBytes(32).toString("base64url");

type PasswordHash = { salt: string; hash: string };

/** No password, chosen at first start for use on the owner's own computer. */
export const passwordless = () => !internal.get<PasswordHash>("password") && internal.get<boolean>("noPassword") === true;
export const hasOwner = () => !!internal.get<PasswordHash>("password") || passwordless();

export function skipPassword() {
  internal.set("noPassword", true);
  if (!internal.get("installedAt")) internal.set("installedAt", Date.now());
}

export function setPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  internal.set("password", { salt, hash } satisfies PasswordHash);
  internal.delete("noPassword");
  if (!internal.get("installedAt")) internal.set("installedAt", Date.now());
}

export function checkPassword(password: string) {
  const saved = internal.get<PasswordHash>("password");
  if (!saved) return false;
  const hash = crypto.scryptSync(password, saved.salt, 64);
  const expected = Buffer.from(saved.hash, "hex");
  return hash.length === expected.length && crypto.timingSafeEqual(hash, expected);
}

export function createSession(userAgent: string | null) {
  const t = token();
  const now = Date.now();
  run(
    "INSERT INTO sessions (id, created_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?)",
    sha(t),
    now,
    now,
    userAgent?.slice(0, 200) ?? null,
  );
  return t;
}

export function sessionValid(t: string | undefined) {
  if (!t) return false;
  const row = get<{ id: string; created_at: number; last_seen_at: number }>(
    "SELECT id, created_at, last_seen_at FROM sessions WHERE id = ?",
    sha(t),
  );
  if (!row) return false;
  const now = Date.now();
  if (now - row.last_seen_at > IDLE_MS) {
    run("DELETE FROM sessions WHERE id = ?", row.id);
    return false;
  }
  if (now - row.last_seen_at > 3600 * 1000) run("UPDATE sessions SET last_seen_at = ? WHERE id = ?", now, row.id);
  return true;
}

export const endSession = (t: string | undefined) => t && run("DELETE FROM sessions WHERE id = ?", sha(t));
export const endAllSessions = () => run("DELETE FROM sessions");
export const pruneSessions = () =>
  run("DELETE FROM sessions WHERE last_seen_at < ?", Date.now() - IDLE_MS);

export function cookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: COOKIE_DAYS * 24 * 3600,
  };
}

/** Give the response a fresh sign-in cookie, secure when the request came over https. */
export function setSessionCookie(req: NextRequest, res: NextResponse) {
  const secure = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  res.cookies.set(COOKIE, createSession(req.headers.get("user-agent")), cookieOptions(secure));
  return res;
}

/** Is the page being rendered for the signed-in owner? */
export async function signedIn() {
  const jar = await cookies();
  return sessionValid(jar.get(COOKIE)?.value);
}

// --- Agent tokens (MCP and REST): one per agent or folder, each revocable ---

export type AgentToken = { id: string; name: string; hash: string; hint: string; createdAt: number };

export function agentTokens(): AgentToken[] {
  const list = internal.get<AgentToken[]>("agentTokens") ?? [];
  // A token made before there could be several.
  const old = internal.get<{ hash: string; createdAt: number; hint: string }>("agentToken");
  if (old) {
    const migrated = [{ id: "agent", name: "Agent", ...old }, ...list];
    internal.set("agentTokens", migrated);
    internal.delete("agentToken");
    return migrated;
  }
  return list;
}

/** Make a token. One with the same name is replaced, so re-running a setup doesn't pile them up. */
export function newAgentToken(name = "Agent") {
  const t = `acm_${token()}`;
  const label = name.trim().slice(0, 60) || "Agent";
  const rest = agentTokens().filter((x) => x.name !== label);
  internal.set("agentTokens", [...rest, { id: crypto.randomBytes(6).toString("hex"), name: label, hash: sha(t), hint: t.slice(-4), createdAt: Date.now() }]);
  return t;
}
export const agentTokenInfo = () => agentTokens()[0] ?? null;
export function revokeAgentToken(id?: string) {
  internal.set("agentTokens", id ? agentTokens().filter((x) => x.id !== id) : []);
}
export function agentTokenValid(t: string | undefined | null) {
  if (!t) return false;
  const a = Buffer.from(sha(t), "hex");
  return agentTokens().some((x) => {
    const b = Buffer.from(x.hash, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

// --- Sign-in attempts: 10 per 15 minutes per address, 50 in all ---
// (The address can be faked behind some proxies, so there's an overall cap too.)
const attempts = new Map<string, number[]>();
let all: number[] = [];
export function allowAttempt(ip: string) {
  const now = Date.now();
  all = all.filter((t) => now - t < 15 * 60 * 1000);
  if (all.length >= 50) return false;
  all.push(now);
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 10) return false;
  recent.push(now);
  attempts.set(ip, recent);
  return true;
}
