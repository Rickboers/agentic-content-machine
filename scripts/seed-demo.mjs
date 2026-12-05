// Fills an empty database with made-up demo data, for trying the app or
// taking screenshots without any API keys. Never run it on your real data.
//   DATA_DIR=./demo-data node scripts/seed-demo.mjs
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

const dir = path.resolve(process.env.DATA_DIR || "./data");
const file = path.join(dir, "acm.db");
if (!fs.existsSync(file)) {
  console.error(`No database at ${file}. Start the app once first so it creates one.`);
  process.exit(1);
}
const db = new DatabaseSync(file);
if (db.prepare("SELECT COUNT(*) AS n FROM creators").get().n > 0 && !process.argv.includes("--force")) {
  console.error("This database already has creators. Use a fresh DATA_DIR for demo data (or pass --force).");
  process.exit(1);
}

const DAY = 864e5;
const now = Date.now();
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const id = () => Math.random().toString(16).slice(2, 18);
const today = new Date(now).toISOString().slice(0, 10);
const dayAgo = (n) => new Date(now - n * DAY).toISOString().slice(0, 10);

const creators = [
  ["instagram", "demo.builder", "Demo Builder"],
  ["tiktok", "automation.lab", "Automation Lab"],
  ["youtube", "@ToolsExplained", "Tools Explained"],
  ["x", "shippingdaily", "Shipping Daily"],
  ["instagram", "nocode.notes", "No-Code Notes"],
];
const topics = [
  "I replaced my whole morning routine with one AI agent",
  "This free tool edits videos faster than I can",
  "Stop writing prompts like this",
  "3 automations every small business needs",
  "I let an AI run my calendar for a week",
  "The fastest way to learn any new tool",
  "Nobody talks about this setting",
  "How I script 10 videos in an hour",
  "This changed how I take notes forever",
  "The one workflow I use every single day",
];
const ins = db.prepare(`INSERT INTO posts (id, source, owner_id, platform, external_id, url, title, thumbnail_url, format, published_at,
  views, likes, comments, shares, saves, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

for (const [platform, handle, name] of creators) {
  const cid = id();
  db.prepare("INSERT INTO creators (id, platform, handle, url, name, created_at, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    cid, platform, handle, `https://example.com/${handle}`, name, now - 40 * DAY, now - 3600e3,
  );
  const usual = 5000 + rand() * 60000;
  for (let i = 0; i < 18; i++) {
    const age = i * 2 + rand() * 2;
    const boost = rand() < 0.12 ? 3 + rand() * 5 : 0.4 + rand() * 1.4;
    const views = Math.round(usual * boost * Math.min(1, 0.3 + age / 7));
    const likes = Math.round(views * (0.02 + rand() * 0.06));
    const format = platform === "youtube" && i % 3 === 0 ? "long" : platform === "x" ? "post" : "short";
    ins.run(`feed:${platform}:${cid}${i}`, "feed", cid, platform, `${cid}${i}`, `https://example.com/${handle}/${i}`,
      topics[(i + handle.length) % topics.length], format, now - age * DAY, views, likes, Math.round(likes * 0.05),
      Math.round(likes * 0.1), Math.round(likes * 0.15), now, now);
  }
}

for (const [platform, handle, base] of [["instagram", "you", 12400], ["tiktok", "you", 8300], ["youtube", "@you", 3100]]) {
  const aid = id();
  db.prepare("INSERT INTO accounts (id, platform, handle, url, created_at, checked_at) VALUES (?, ?, ?, ?, ?, ?)").run(aid, platform, handle, `https://example.com/${handle}`, now - 60 * DAY, now - 3600e3);
  let f = base;
  for (let d = 60; d >= 0; d--) {
    f += Math.round(5 + rand() * 40 + (d < 10 ? 30 : 0));
    db.prepare("INSERT INTO follower_days (account_id, day, followers) VALUES (?, ?, ?)").run(aid, dayAgo(d), f);
  }
  for (let i = 0; i < 14; i++) {
    const views = Math.round(1500 + rand() * 9000 * (rand() < 0.15 ? 4 : 1));
    const likes = Math.round(views * (0.03 + rand() * 0.05));
    ins.run(`own:${platform}:${aid}${i}`, "own", aid, platform, `${aid}${i}`, `https://example.com/${handle}/${i}`,
      topics[i % topics.length], platform === "youtube" && i % 4 === 0 ? "long" : "short", now - (i * 2.2 + 0.4) * DAY,
      views, platform === "youtube" ? null : likes, platform === "youtube" ? null : Math.round(likes * 0.06), Math.round(likes * 0.1), Math.round(likes * 0.12), now, now);
  }
}

const stages = ["idea", "idea", "idea", "script", "script", "film", "edit", "post"];
const vids = ["Why your AI notes app is lying to you", "One prompt that fixes bad thumbnails", "My 5 minute editing setup", "Testing every free AI video tool",
  "The agent that answers my DMs", "A day of building with AI", "What I'd learn first in 2027", "This automation saved me 6 hours"];
vids.forEach((title, i) => {
  const vid = id();
  const stage = stages[i];
  const changed = now - (i * 1.7 + 0.3) * DAY;
  db.prepare(`INSERT INTO videos (id, title, format, stage, script, notes, position, created_at, updated_at, stage_changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(vid, title, i === 5 ? "long" : "short", stage,
    stage === "idea" ? "" : "Most people use this wrong.\n\nHere's the setup I use every day, in three steps.\n\n[Screen recording: the settings page]\n\nTry it today and tell me what you build.",
    "", i, changed - DAY, changed, changed);
  db.prepare("INSERT INTO video_moves (video_id, stage, at) VALUES (?, ?, ?)").run(vid, stage, changed);
});
console.log(`Demo data added to ${file} (${today}).`);
