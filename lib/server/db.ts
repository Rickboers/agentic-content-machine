// One SQLite file holds everything except media. Node's built-in driver, so
// there is nothing native to compile and the Docker image stays small.
import { DatabaseSync, type StatementSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || "./data");

const MIGRATIONS: string[] = [
  // 1: everything the first release needs
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,           -- sha256 of the cookie token
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    user_agent TEXT
  );

  CREATE TABLE videos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    format TEXT NOT NULL DEFAULT 'short',        -- short | long
    stage TEXT NOT NULL DEFAULT 'idea',          -- idea | script | film | edit | post
    script TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    source_url TEXT,
    source_title TEXT,
    source_creator TEXT,
    suggested INTEGER NOT NULL DEFAULT 0,        -- 1 when the daily ideas agent made it
    post_json TEXT NOT NULL DEFAULT '{}',        -- per-platform text and posted links
    thumbnail_key TEXT,
    post_version_id TEXT,
    position REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    stage_changed_at INTEGER NOT NULL,
    ready_at INTEGER,
    posted_at INTEGER,
    archived_at INTEGER
  );
  CREATE INDEX videos_stage ON videos(stage, archived_at);

  CREATE TABLE video_moves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX video_moves_video ON video_moves(video_id);

  CREATE TABLE script_versions (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    script TEXT NOT NULL,
    note TEXT,
    author TEXT NOT NULL DEFAULT 'you',          -- you | agent
    created_at INTEGER NOT NULL
  );
  CREATE INDEX script_versions_video ON script_versions(video_id, number);

  CREATE TABLE edit_versions (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    file_key TEXT NOT NULL,
    name TEXT NOT NULL,
    size INTEGER,
    mime TEXT,
    duration REAL,
    width INTEGER,
    height INTEGER,
    note TEXT,
    author TEXT NOT NULL DEFAULT 'you',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX edit_versions_video ON edit_versions(video_id, number);

  CREATE TABLE comments (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    target TEXT NOT NULL DEFAULT 'script',       -- script | edit
    version_id TEXT,                             -- edit version, when on one
    at_seconds REAL,                             -- moment in that version
    quote TEXT,                                  -- script words it is about
    body TEXT NOT NULL,
    reply TEXT,
    author TEXT NOT NULL DEFAULT 'you',
    resolved_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX comments_video ON comments(video_id, target);

  CREATE TABLE creators (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL,                      -- instagram | tiktok | youtube | x
    handle TEXT NOT NULL,
    url TEXT NOT NULL,
    channel_id TEXT,
    name TEXT,
    avatar_url TEXT,
    created_at INTEGER NOT NULL,
    checked_at INTEGER,
    error TEXT,
    UNIQUE(platform, handle)
  );

  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL UNIQUE,
    handle TEXT NOT NULL,
    url TEXT NOT NULL,
    channel_id TEXT,
    created_at INTEGER NOT NULL,
    checked_at INTEGER,
    error TEXT
  );

  CREATE TABLE follower_days (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    followers INTEGER NOT NULL,
    PRIMARY KEY (account_id, day)
  );

  CREATE TABLE posts (
    id TEXT PRIMARY KEY,                         -- source:platform:external id
    source TEXT NOT NULL,                        -- feed | own
    owner_id TEXT NOT NULL,                      -- creator id or account id
    platform TEXT NOT NULL,
    external_id TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT,
    thumb_key TEXT,
    format TEXT NOT NULL,                        -- short | long | post
    published_at INTEGER,
    views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER,
    first_seen_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    alerted_at INTEGER
  );
  CREATE INDEX posts_source ON posts(source, published_at);
  CREATE INDEX posts_owner ON posts(owner_id);

  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    url TEXT,
    created_at INTEGER NOT NULL,
    read_at INTEGER
  );

  CREATE TABLE push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE jobs (
    name TEXT PRIMARY KEY,
    last_run_at INTEGER,
    last_key TEXT,
    last_error TEXT
  );

  CREATE TABLE uploads (
    token TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    kind TEXT NOT NULL,                          -- edit | thumbnail
    file_key TEXT NOT NULL,
    name TEXT,
    expires_at INTEGER NOT NULL,
    used_at INTEGER
  );
  `,
];

function open() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, "acm.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec("CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY, at INTEGER)");
  const done = new Set(
    (db.prepare("SELECT version FROM _migrations").all() as { version: number }[]).map((r) => r.version),
  );
  MIGRATIONS.forEach((sql, i) => {
    const version = i + 1;
    if (done.has(version)) return;
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO _migrations VALUES (?, ?)").run(version, Date.now());
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  return db;
}

const g = globalThis as unknown as { __acmDb?: DatabaseSync };
export function db(): DatabaseSync {
  if (!g.__acmDb) g.__acmDb = open();
  return g.__acmDb;
}

type Param = string | number | null | bigint | Uint8Array;
type Row = Record<string, unknown>;
// Each query is compiled once and reused.
const statements = new Map<string, StatementSync>();
function stmt(sql: string) {
  let s = statements.get(sql);
  if (!s) {
    s = db().prepare(sql);
    statements.set(sql, s);
  }
  return s;
}
export const all = <T = Row>(sql: string, ...params: Param[]) => stmt(sql).all(...params) as T[];
export const get = <T = Row>(sql: string, ...params: Param[]) => stmt(sql).get(...params) as T | undefined;
export const run = (sql: string, ...params: Param[]) => stmt(sql).run(...params);

export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);
