// `npm run doctor` (or `docker compose exec app node scripts/doctor.mjs`):
// checks the setup for real and says what to fix. Prints no secrets.
// The provider checks read account info only, never posts, so they cost nothing.
import fs from "node:fs";

const env = { ...process.env };
if (fs.existsSync(".env"))
  for (const row of fs.readFileSync(".env", "utf8").split("\n")) {
    const m = row.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
const set = (k) => !!(env[k] && env[k].trim());
let failed = 0;
const line = (ok, name, detail, fix) => {
  const mark = ok === true ? "✓" : ok === false ? "✗" : "–";
  if (ok === false) failed++;
  console.log(`${mark} ${name}: ${detail}${fix && ok !== true ? `\n    → ${fix}` : ""}`);
};
const get = (url, init = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) }).catch(() => null);

console.log("Agentic Content Machine: setup check\n");

const [major, minor] = process.versions.node.split(".").map(Number);
line(major > 22 || (major === 22 && minor >= 13), "Node", process.versions.node, "Use Node 22.13 or newer (or run it with Docker).");

let base = `http://127.0.0.1:${env.PORT || 3000}`;
let health = await get(`${base}/api/health`);
if (!health?.ok && env.APP_URL) {
  base = env.APP_URL.replace(/\/$/, "");
  health = await get(`${base}/api/health`);
}
line(health?.ok ?? false, "App", health?.ok ? `running at ${base}` : `not answering at ${base}`, "Start it: docker compose up -d (or npm run build && npm start).");

if (!set("TIKHUB_API_KEY")) line(null, "TikHub", "not in .env (it may be saved in Settings instead; check there)");
else {
  const r = await get("https://api.tikhub.io/api/v1/tikhub/user/get_user_info", { headers: { Authorization: `Bearer ${env.TIKHUB_API_KEY.trim()}` } });
  if (!r) line(null, "TikHub", "couldn't reach tikhub.io");
  else if (!r.ok) line(false, "TikHub", `key rejected (${r.status})`, "Make a new API key in the TikHub dashboard.");
  else {
    const u = (await r.json().catch(() => ({}))).user_data ?? {};
    const balance = (u.balance ?? 0) + (u.free_credit ?? 0);
    line(balance > 0, "TikHub", `key works, balance $${balance.toFixed(2)}`, "Top up the TikHub balance.");
  }
}

if (!set("YOUTUBE_API_KEY")) line(null, "YouTube key (optional)", "not set");
else {
  const r = await get(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=@YouTube&key=${encodeURIComponent(env.YOUTUBE_API_KEY.trim())}`);
  line(r ? r.ok : null, "YouTube key (optional)", r ? (r.ok ? "works" : `refused (${r.status})`) : "couldn't reach Google", "Enable YouTube Data API v3 for the key's project.");
}

if (!set("ANTHROPIC_API_KEY")) line(null, "Anthropic key (optional)", "not set (only for built-in AI)");
else {
  const r = await get("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": env.ANTHROPIC_API_KEY.trim(), "anthropic-version": "2023-06-01" } });
  line(r ? r.ok : null, "Anthropic key (optional)", r ? (r.ok ? "works" : `refused (${r.status})`) : "couldn't reach Anthropic", "Make a new key at console.anthropic.com.");
}

const s3 = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"];
if (!s3.some(set)) line(null, "Storage", "disk (an R2 bucket is recommended for editing; it can also be set in Settings → Storage)");
else if (!s3.every(set)) line(false, "Storage", `only some S3_* values are set (missing ${s3.filter((k) => !set(k)).join(", ")})`, "Fill in all four, or none.");
else {
  try {
    const { AwsClient } = await import("aws4fetch");
    const c = new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID.trim(), secretAccessKey: env.S3_SECRET_ACCESS_KEY.trim(), service: "s3", region: env.S3_REGION || "auto" });
    const url = `${env.S3_ENDPOINT.trim().replace(/\/$/, "")}/${env.S3_BUCKET.trim()}/acm-doctor-${Date.now()}.txt`;
    const put = await c.fetch(url, { method: "PUT", body: "ok" });
    if (!put.ok) throw Error(`write refused (${put.status})`);
    const back = await c.fetch(url);
    if (!back.ok) throw Error(`read refused (${back.status})`);
    await c.fetch(url, { method: "DELETE" });
    line(true, "Storage", `bucket "${env.S3_BUCKET.trim()}" works (write, read, remove)`);
  } catch (e) {
    line(false, "Storage", e.message, "Check the endpoint (https://<account id>.r2.cloudflarestorage.com), bucket name, and that the token has Object Read & Write on the bucket.");
  }
}

console.log(
  failed
    ? `\n${failed} thing${failed > 1 ? "s" : ""} to fix.`
    : `\nAll good. Next: open ${base}, and see Settings → Connections for keys saved in the app.`,
);
process.exit(failed ? 1 : 0);
