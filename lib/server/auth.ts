// One owner, one password. Sessions are random tokens kept as hashes, and
// agents use a separate bearer token made in Settings.
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { get, run } from "./db";
import { internal } from "./settings";

export const COOKIE = "acm_session";
const IDLE_MS = 30 * 24 * 3600 * 1000;
const MAX_MS = 90 * 24 * 3600 * 1000;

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
  if (now - row.last_seen_at > IDLE_MS || now - row.created_at > MAX_MS) {
    run("DELETE FROM sessions WHERE id = ?", row.id);
    return false;
  }
  if (now - row.last_seen_at > 3600 * 1000) run("UPDATE sessions SET last_seen_at = ? WHERE id = ?", now, row.id);
  return true;
}

export const endSession = (t: string | undefined) => t && run("DELETE FROM sessions WHERE id = ?", sha(t));
export const endAllSessions = () => run("DELETE FROM sessions");
export const pruneSessions = () =>
  run("DELETE FROM sessions WHERE last_seen_at < ? OR created_at < ?", Date.now() - IDLE_MS, Date.now() - MAX_MS);

export function cookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: Math.floor(MAX_MS / 1000),
  };
}

/** Is the page being rendered for the signed-in owner? */
export async function signedIn() {
  const jar = await cookies();
  return sessionValid(jar.get(COOKIE)?.value);
}

// --- Agent token (MCP and REST) ---

export function newAgentToken() {
  const t = `acm_${token()}`;
  internal.set("agentToken", { hash: sha(t), createdAt: Date.now(), hint: t.slice(-4) });
  return t;
}
export const agentTokenInfo = () => internal.get<{ hash: string; createdAt: number; hint: string }>("agentToken") ?? null;
export const revokeAgentToken = () => internal.delete("agentToken");
export function agentTokenValid(t: string | undefined | null) {
  const saved = agentTokenInfo();
  if (!t || !saved) return false;
  const a = Buffer.from(sha(t), "hex");
  const b = Buffer.from(saved.hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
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
