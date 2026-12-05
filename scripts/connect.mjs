// Connect an AI agent to the Content Machine over MCP, from a terminal on the
// machine where it runs. Makes a token (you're on the machine, so you're the
// owner) and adds the server to your agent.
//
//   npm run connect                      print the address, a token and configs
//   npm run connect -- --claude          add it to Claude Code (all folders)
//   npm run connect -- --cursor          add it to Cursor (~/.cursor/mcp.json)
//   npm run connect -- --folder <dir>    write <dir>/.mcp.json (that folder only)
//   --name "My agent"   label for the token (one per agent; same name replaces)
//   --url <address>     the app's address (default APP_URL or http://localhost:3000)
//
// Docker: docker compose exec app node scripts/connect.mjs   (then run the
// printed command on your computer)
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const value = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

const env = { ...process.env };
if (fs.existsSync(".env"))
  for (const row of fs.readFileSync(".env", "utf8").split("\n")) {
    const m = row.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }

const dbFile = path.join(path.resolve(env.DATA_DIR || "data"), "acm.db");
if (!fs.existsSync(dbFile)) {
  console.error(`No database at ${dbFile}. Start the app once first (and run this from its folder, or set DATA_DIR).`);
  process.exit(1);
}
const base = (value("--url") || env.APP_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, "");
const url = `${base}/api/mcp`;
const name = value("--name") || (flag("--claude") ? "Claude Code" : flag("--cursor") ? "Cursor" : flag("--folder") ? "Editing folder" : "AI agent");

// Make the token the same way the app does (Settings → Agents).
const db = new DatabaseSync(dbFile);
const read = (key) => {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(`internal.${key}`);
  return row ? JSON.parse(row.value) : undefined;
};
const write = (key, v) =>
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(`internal.${key}`, JSON.stringify(v));
let tokens = read("agentTokens") ?? [];
const old = read("agentToken");
if (old) {
  tokens = [{ id: "agent", name: "Agent", ...old }, ...tokens];
  db.prepare("DELETE FROM settings WHERE key = 'internal.agentToken'").run();
}
const token = `acm_${randomBytes(32).toString("base64url")}`;
tokens = tokens.filter((t) => t.name !== name);
tokens.push({ id: randomBytes(6).toString("hex"), name, hash: createHash("sha256").update(token).digest("hex"), hint: token.slice(-4), createdAt: Date.now() });
write("agentTokens", tokens);

const server = { type: "http", url, headers: { Authorization: `Bearer ${token}` } };
const claudeCmd = ["mcp", "add", "--scope", "user", "--transport", "http", "content-machine", url, "--header", `Authorization: Bearer ${token}`];
let done = false;

if (flag("--claude")) {
  const has = spawnSync("claude", ["--version"], { stdio: "ignore" }).status === 0;
  if (!has) console.log("Claude Code isn't installed here, so here's the command to run where it is:");
  else {
    spawnSync("claude", ["mcp", "remove", "--scope", "user", "content-machine"], { stdio: "ignore" });
    execFileSync("claude", claudeCmd, { stdio: "inherit" });
    console.log("✓ Added to Claude Code for all folders. Start `claude` and the content-machine tools are there.");
    done = true;
  }
}
if (flag("--cursor")) {
  const file = path.join(os.homedir(), ".cursor", "mcp.json");
  const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  cfg.mcpServers = { ...(cfg.mcpServers ?? {}), "content-machine": { url, headers: server.headers } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(cfg, null, 2)}\n`, { mode: 0o600 });
  console.log(`✓ Added to Cursor (${file}).`);
  done = true;
}
if (flag("--folder")) {
  const dir = path.resolve(value("--folder"));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, ".mcp.json");
  const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  cfg.mcpServers = { ...(cfg.mcpServers ?? {}), "content-machine": server };
  fs.writeFileSync(file, `${JSON.stringify(cfg, null, 2)}\n`, { mode: 0o600 });
  console.log(`✓ Wrote ${file}. Agents opened in that folder are connected (Claude Code asks once to allow it). Keep it out of git.`);
  done = true;
}

if (!done) {
  const q = (s) => `'${s.replace(/'/g, "'\\''")}'`;
  console.log(`Content Machine MCP server: ${url}
Token "${name}" (shown once; revoke it in Settings → Agents): ${token}

Claude Code:
  claude ${claudeCmd.map((a, i) => ([6, 7, 9].includes(i) ? q(a) : a)).join(" ")}

Cursor, Claude Desktop (via mcp-remote), VS Code and most other clients:
${JSON.stringify({ mcpServers: { "content-machine": server } }, null, 2)}

Codex (~/.codex/config.toml), with the token in CONTENT_MACHINE_TOKEN:
  [mcp_servers.content-machine]
  url = "${url}"
  bearer_token_env_var = "CONTENT_MACHINE_TOKEN"`);
}
