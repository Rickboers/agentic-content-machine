// Videos move through Ideas → Script → Film → Edit → Post. Scripts and edits
// keep numbered versions, and comments point at a line of the script or a
// moment in an edit, so you (or an agent) can improve it round by round.
import crypto from "node:crypto";
import { STAGE_IDS, type Comment, type EditVersion, type Format, type PostPackage, type ScriptVersion, type Stage, type Video } from "@/lib/types";
import { all, get, newId, run, tx } from "./db";
import { bad, isWebUrl, notFound } from "./api";
import { contentTypeOf, deleteFile, fileName, fileSize, fileUrl, signedPut } from "./storage";

const DAY = 864e5;
export const STUCK_DAYS = 7;

type VideoRow = {
  id: string; title: string; format: Format; stage: Stage; script: string; notes: string; source_url: string | null;
  source_title: string | null; source_creator: string | null; suggested: number; post_json: string; thumbnail_key: string | null;
  post_version_id: string | null; position: number; created_at: number; updated_at: number; stage_changed_at: number;
  ready_at: number | null; posted_at: number | null; archived_at: number | null; open_comments?: number; versions?: number;
};

function toVideo(r: VideoRow): Video {
  let post: PostPackage = {};
  try {
    post = JSON.parse(r.post_json) as PostPackage;
  } catch {}
  return {
    id: r.id, title: r.title, format: r.format, stage: r.stage, script: r.script, notes: r.notes,
    sourceUrl: r.source_url, sourceTitle: r.source_title, sourceCreator: r.source_creator, suggested: !!r.suggested,
    post, thumbnailUrl: r.thumbnail_key ? fileUrl(r.thumbnail_key) : null, postVersionId: r.post_version_id,
    createdAt: r.created_at, updatedAt: r.updated_at, stageChangedAt: r.stage_changed_at, readyAt: r.ready_at,
    postedAt: r.posted_at, archivedAt: r.archived_at, openComments: r.open_comments ?? 0, versions: r.versions ?? 0,
  };
}

const SELECT = `SELECT v.*,
  (SELECT COUNT(*) FROM comments c WHERE c.video_id = v.id AND c.resolved_at IS NULL) AS open_comments,
  (SELECT COUNT(*) FROM edit_versions e WHERE e.video_id = v.id) AS versions
  FROM videos v`;

export function listVideos(opts: { archived?: boolean } = {}) {
  return all<VideoRow>(`${SELECT} WHERE v.archived_at IS ${opts.archived ? "NOT NULL" : "NULL"} ORDER BY v.position, v.created_at DESC`).map(toVideo);
}

function row(id: string) {
  const r = get<VideoRow>(`${SELECT} WHERE v.id = ?`, id);
  if (!r) throw notFound("Video not found");
  return r;
}
export const getVideo = (id: string) => toVideo(row(id));

export function videoDetail(id: string) {
  const video = getVideo(id);
  return {
    video,
    scriptVersions: listScriptVersions(id),
    editVersions: listEditVersions(id),
    comments: listComments(id),
  };
}

export function createVideo(input: {
  title: string; format?: Format; stage?: Stage; script?: string; notes?: string;
  sourceUrl?: string | null; sourceTitle?: string | null; sourceCreator?: string | null; suggested?: boolean;
}) {
  const title = input.title.trim().slice(0, 300);
  if (!title) throw bad("Give the video a title.");
  const stage = input.stage ?? "idea";
  if (!STAGE_IDS.includes(stage)) throw bad("Unknown stage.");
  if (input.sourceUrl && !isWebUrl(input.sourceUrl)) throw bad("The source link must start with http:// or https://.");
  if (input.sourceUrl) {
    const dupe = get<{ id: string }>("SELECT id FROM videos WHERE source_url = ? AND archived_at IS NULL", input.sourceUrl);
    if (dupe) return getVideo(dupe.id);
  }
  const id = newId();
  const now = Date.now();
  const top = get<{ p: number | null }>("SELECT MIN(position) AS p FROM videos")?.p ?? 0;
  tx(() => {
    run(
      `INSERT INTO videos (id, title, format, stage, script, notes, source_url, source_title, source_creator, suggested,
       position, created_at, updated_at, stage_changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, title, input.format === "long" ? "long" : "short", stage, input.script ?? "", input.notes ?? "",
      input.sourceUrl ?? null, input.sourceTitle ?? null, input.sourceCreator ?? null, input.suggested ? 1 : 0, top - 1, now, now, now,
    );
    run("INSERT INTO video_moves (video_id, stage, at) VALUES (?, ?, ?)", id, stage, now);
  });
  return getVideo(id);
}

export function updateVideo(
  id: string,
  patch: Partial<{ title: string; format: Format; script: string; notes: string; post: PostPackage; sourceUrl: string | null }>,
  author: "you" | "agent" = "you",
  scriptNote?: string,
) {
  const v = row(id);
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw bad("Title can't be empty.");
    sets.push("title = ?"); vals.push(patch.title.trim().slice(0, 300));
  }
  if (patch.format !== undefined) { sets.push("format = ?"); vals.push(patch.format === "long" ? "long" : "short"); }
  if (patch.script !== undefined) { sets.push("script = ?"); vals.push(patch.script.slice(0, 200000)); }
  if (patch.notes !== undefined) { sets.push("notes = ?"); vals.push(patch.notes.slice(0, 100000)); }
  if (patch.sourceUrl !== undefined) {
    if (patch.sourceUrl && !isWebUrl(patch.sourceUrl)) throw bad("The source link must start with http:// or https://.");
    sets.push("source_url = ?"); vals.push(patch.sourceUrl);
  }
  if (patch.post !== undefined) {
    let current: PostPackage = {};
    try { current = JSON.parse(v.post_json); } catch {}
    const merged: PostPackage = { ...current };
    for (const [k, val] of Object.entries(patch.post))
      merged[k] = { ...current[k], ...val, fields: { ...current[k]?.fields, ...val?.fields } };
    sets.push("post_json = ?"); vals.push(JSON.stringify(merged));
  }
  if (!sets.length) return getVideo(id);
  sets.push("updated_at = ?"); vals.push(Date.now());
  run(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`, ...vals, id);
  // An agent's script change is always kept as its own version, so nothing is lost.
  if (author === "agent" && patch.script !== undefined && patch.script !== v.script) saveScriptVersion(id, scriptNote?.trim() || "Written by an agent", "agent");
  return getVideo(id);
}

export function moveVideo(id: string, to: Stage | "next" | "back") {
  const v = row(id);
  const i = STAGE_IDS.indexOf(v.stage);
  const stage = to === "next" ? STAGE_IDS[Math.min(i + 1, STAGE_IDS.length - 1)] : to === "back" ? STAGE_IDS[Math.max(i - 1, 0)] : to;
  if (!STAGE_IDS.includes(stage)) throw bad("Unknown stage.");
  if (stage === v.stage) return getVideo(id);
  const now = Date.now();
  tx(() => {
    // Ready to post only makes sense in Post.
    run("UPDATE videos SET stage = ?, stage_changed_at = ?, updated_at = ?, ready_at = CASE WHEN ? = 'post' THEN ready_at ELSE NULL END WHERE id = ?",
      stage, now, now, stage, id);
    run("INSERT INTO video_moves (video_id, stage, at) VALUES (?, ?, ?)", id, stage, now);
  });
  return getVideo(id);
}

export function setPosted(id: string, posted: boolean) {
  const v = row(id);
  const now = Date.now();
  if (posted && v.stage !== "post") moveVideo(id, "post");
  run("UPDATE videos SET posted_at = ?, updated_at = ? WHERE id = ?", posted ? (v.posted_at ?? now) : null, now, id);
  return getVideo(id);
}

export function setReady(id: string, ready: boolean) {
  const v = row(id);
  if (ready && v.stage !== "post") moveVideo(id, "post");
  run("UPDATE videos SET ready_at = ?, updated_at = ? WHERE id = ?", ready ? Date.now() : null, Date.now(), id);
  return getVideo(id);
}

export function setArchived(id: string, archived: boolean) {
  row(id);
  run("UPDATE videos SET archived_at = ?, updated_at = ? WHERE id = ?", archived ? Date.now() : null, Date.now(), id);
  return getVideo(id);
}

export async function deleteVideo(id: string) {
  const v = row(id);
  const files = all<{ file_key: string }>("SELECT file_key FROM edit_versions WHERE video_id = ?", id);
  run("DELETE FROM videos WHERE id = ?", id);
  for (const f of files) await deleteFile(f.file_key);
  await deleteFile(v.thumbnail_key);
}

export function reorder(id: string, position: number) {
  row(id);
  run("UPDATE videos SET position = ? WHERE id = ?", position, id);
}

// --- Script versions ---

export function listScriptVersions(videoId: string): ScriptVersion[] {
  return all<{ id: string; number: number; script: string; note: string | null; author: string; created_at: number }>(
    "SELECT * FROM script_versions WHERE video_id = ? ORDER BY number DESC",
    videoId,
  ).map((r) => ({ id: r.id, number: r.number, script: r.script, note: r.note, author: r.author, createdAt: r.created_at }));
}

export function saveScriptVersion(videoId: string, note: string | null, author: string) {
  const v = row(videoId);
  const last = get<{ number: number; script: string }>("SELECT number, script FROM script_versions WHERE video_id = ? ORDER BY number DESC LIMIT 1", videoId);
  if (last && last.script === v.script) return listScriptVersions(videoId)[0];
  const id = newId();
  run(
    "INSERT INTO script_versions (id, video_id, number, script, note, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id, videoId, (last?.number ?? 0) + 1, v.script, note?.slice(0, 500) ?? null, author, Date.now(),
  );
  return listScriptVersions(videoId)[0];
}

export function restoreScriptVersion(videoId: string, versionId: string) {
  const ver = get<{ script: string }>("SELECT script FROM script_versions WHERE id = ? AND video_id = ?", versionId, videoId);
  if (!ver) throw notFound("Version not found");
  saveScriptVersion(videoId, "Before restoring an older version", "you");
  run("UPDATE videos SET script = ?, updated_at = ? WHERE id = ?", ver.script, Date.now(), videoId);
  return getVideo(videoId);
}

// --- Comments ---

type CommentRow = {
  id: string; target: "script" | "edit"; version_id: string | null; at_seconds: number | null; quote: string | null;
  body: string; reply: string | null; author: string; resolved_at: number | null; created_at: number;
};
export function listComments(videoId: string): Comment[] {
  return all<CommentRow>("SELECT * FROM comments WHERE video_id = ? ORDER BY created_at", videoId).map((c) => ({
    id: c.id, target: c.target, versionId: c.version_id, atSeconds: c.at_seconds, quote: c.quote, body: c.body,
    reply: c.reply, author: c.author, resolvedAt: c.resolved_at, createdAt: c.created_at,
  }));
}

export function addComment(
  videoId: string,
  c: { target?: "script" | "edit"; versionId?: string | null; atSeconds?: number | null; quote?: string | null; body: string },
  author: string,
) {
  row(videoId);
  const body = c.body.trim().slice(0, 5000);
  if (!body) throw bad("Write something first.");
  const target = c.target === "edit" || c.versionId ? "edit" : "script";
  if (c.versionId && !get("SELECT id FROM edit_versions WHERE id = ? AND video_id = ?", c.versionId, videoId)) throw notFound("Version not found");
  const id = newId();
  run(
    "INSERT INTO comments (id, video_id, target, version_id, at_seconds, quote, body, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    id, videoId, target, c.versionId ?? null, c.atSeconds ?? null, c.quote?.slice(0, 1000) ?? null, body, author, Date.now(),
  );
  return listComments(videoId).find((x) => x.id === id)!;
}

export function updateComment(id: string, patch: { body?: string; reply?: string | null; resolved?: boolean }) {
  const c = get<CommentRow & { video_id: string }>("SELECT * FROM comments WHERE id = ?", id);
  if (!c) throw notFound("Comment not found");
  if (patch.body !== undefined) run("UPDATE comments SET body = ? WHERE id = ?", patch.body.trim().slice(0, 5000), id);
  if (patch.reply !== undefined) run("UPDATE comments SET reply = ? WHERE id = ?", patch.reply?.slice(0, 5000) ?? null, id);
  if (patch.resolved !== undefined) run("UPDATE comments SET resolved_at = ? WHERE id = ?", patch.resolved ? Date.now() : null, id);
  return listComments(c.video_id).find((x) => x.id === id)!;
}

export const commentVideoId = (id: string) => get<{ video_id: string }>("SELECT video_id FROM comments WHERE id = ?", id)?.video_id ?? "";

export function deleteComment(id: string) {
  run("DELETE FROM comments WHERE id = ?", id);
}

// --- Edit versions and uploads ---

type EditRow = {
  id: string; video_id: string; number: number; file_key: string; name: string; size: number | null; mime: string | null;
  duration: number | null; width: number | null; height: number | null; note: string | null; author: string; created_at: number;
};
export function listEditVersions(videoId: string): EditVersion[] {
  return all<EditRow>("SELECT * FROM edit_versions WHERE video_id = ? ORDER BY number DESC", videoId).map((e) => ({
    id: e.id, number: e.number, url: fileUrl(e.file_key), name: e.name, size: e.size, mime: e.mime, duration: e.duration,
    width: e.width, height: e.height, note: e.note, author: e.author, createdAt: e.created_at,
  }));
}

const VIDEO_TYPES = /^video\/(mp4|quicktime|webm|x-m4v)$/;
const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;

/**
 * Start an upload. Returns where to PUT the file: the S3/R2 bucket directly
 * when one is set up, otherwise this app's own upload address. Either way the
 * caller finishes with `finishUpload` (or the browser route does it for you).
 */
export async function createUpload(
  videoId: string,
  kind: "edit" | "thumbnail",
  name: string,
  contentType: string | undefined,
  baseUrl: string,
  viaApp = false,
) {
  row(videoId);
  const type = contentType || contentTypeOf(name);
  if (kind === "edit" && !VIDEO_TYPES.test(type)) throw bad("Upload an mp4, mov or webm video.");
  if (kind === "thumbnail" && !IMAGE_TYPES.test(type)) throw bad("Upload a jpg, png or webp picture.");
  const token = crypto.randomBytes(24).toString("base64url");
  const key = `videos/${videoId}/${kind === "edit" ? "edit" : "thumb"}-${token.slice(0, 8)}-${fileName(name)}`;
  run(
    "INSERT INTO uploads (token, video_id, kind, file_key, name, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
    token, videoId, kind, key, name.slice(0, 200), Date.now() + 6 * 3600 * 1000,
  );
  // Browsers upload through the app, so a bucket needs no CORS setup.
  const direct = viaApp ? null : await signedPut(key, type);
  return {
    uploadId: token,
    method: "PUT" as const,
    url: direct ?? `${baseUrl}/api/upload/${token}`,
    headers: { "content-type": type },
    expiresInSeconds: 6 * 3600,
  };
}

export function uploadByToken(token: string) {
  const u = get<{ token: string; video_id: string; kind: "edit" | "thumbnail"; file_key: string; name: string | null; expires_at: number; used_at: number | null }>(
    "SELECT * FROM uploads WHERE token = ?",
    token,
  );
  if (!u || u.expires_at < Date.now()) throw notFound("This upload link has expired. Start a new upload.");
  return u;
}

export async function finishUpload(
  token: string,
  meta: { name?: string; note?: string | null; duration?: number | null; width?: number | null; height?: number | null },
  author: string,
) {
  const u = uploadByToken(token);
  if (u.used_at) throw bad("This upload was already finished.");
  const size = await fileSize(u.file_key);
  if (size == null || size === 0) throw bad("The file hasn't arrived yet. PUT it to the upload URL first.");
  run("UPDATE uploads SET used_at = ? WHERE token = ?", Date.now(), token);
  if (u.kind === "thumbnail") {
    const old = get<{ thumbnail_key: string | null }>("SELECT thumbnail_key FROM videos WHERE id = ?", u.video_id)?.thumbnail_key;
    run("UPDATE videos SET thumbnail_key = ?, updated_at = ? WHERE id = ?", u.file_key, Date.now(), u.video_id);
    await deleteFile(old);
    return { kind: "thumbnail" as const, video: getVideo(u.video_id) };
  }
  const number = (get<{ n: number | null }>("SELECT MAX(number) AS n FROM edit_versions WHERE video_id = ?", u.video_id)?.n ?? 0) + 1;
  const id = newId();
  run(
    `INSERT INTO edit_versions (id, video_id, number, file_key, name, size, mime, duration, width, height, note, author, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, u.video_id, number, u.file_key, (meta.name || u.name || u.file_key.split("/").pop()!).slice(0, 200), size, contentTypeOf(u.file_key),
    meta.duration ?? null, meta.width ?? null, meta.height ?? null, meta.note?.slice(0, 2000) ?? null, author, Date.now(),
  );
  const v = row(u.video_id);
  if (v.stage === "idea" || v.stage === "script" || v.stage === "film") moveVideo(u.video_id, "edit");
  return { kind: "edit" as const, videoId: u.video_id, version: listEditVersions(u.video_id).find((e) => e.id === id)! };
}

export function updateEditVersion(id: string, patch: { note?: string | null }) {
  const e = get<EditRow>("SELECT * FROM edit_versions WHERE id = ?", id);
  if (!e) throw notFound("Version not found");
  if (patch.note !== undefined) run("UPDATE edit_versions SET note = ? WHERE id = ?", patch.note?.slice(0, 2000) ?? null, id);
  return listEditVersions(e.video_id).find((x) => x.id === id)!;
}

export async function deleteEditVersion(id: string) {
  const e = get<EditRow>("SELECT * FROM edit_versions WHERE id = ?", id);
  if (!e) throw notFound("Version not found");
  run("DELETE FROM edit_versions WHERE id = ?", id);
  run("UPDATE videos SET post_version_id = NULL WHERE post_version_id = ?", id);
  await deleteFile(e.file_key);
}

export function usePostVersion(videoId: string, versionId: string | null) {
  row(videoId);
  if (versionId && !get("SELECT id FROM edit_versions WHERE id = ? AND video_id = ?", versionId, videoId)) throw notFound("Version not found");
  run("UPDATE videos SET post_version_id = ?, updated_at = ? WHERE id = ?", versionId, Date.now(), videoId);
  return getVideo(videoId);
}

/** Keep each video's newest 3 versions; older ones go after a week, unless used for the post. */
export async function pruneEditVersions() {
  const old = all<EditRow>(
    `SELECT e.* FROM edit_versions e WHERE e.created_at < ?
     AND e.id NOT IN (SELECT post_version_id FROM videos WHERE post_version_id IS NOT NULL)
     AND (SELECT COUNT(*) FROM edit_versions n WHERE n.video_id = e.video_id AND n.number > e.number) >= 3`,
    Date.now() - 7 * DAY,
  );
  for (const e of old) await deleteEditVersion(e.id);
  return old.length;
}

// --- The line as a factory: where work waits ---

export function pipeline(now = Date.now()) {
  const videos = listVideos();
  const working = videos.filter((v) => !v.postedAt && !v.readyAt);
  const stages = STAGE_IDS.map((stage) => {
    const here = working.filter((v) => v.stage === stage);
    return {
      stage,
      count: here.length,
      waitingDays: here.reduce((s, v) => s + (now - v.stageChangedAt) / DAY, 0),
      stuck: stage === "idea" ? 0 : here.filter((v) => now - v.stageChangedAt >= STUCK_DAYS * DAY).length,
    };
  });
  const candidates = stages.filter((s) => s.stage !== "idea" && s.count > 0);
  const bottleneck = candidates.length ? candidates.reduce((a, b) => (b.waitingDays > a.waitingDays ? b : a)).stage : null;
  return {
    stages,
    bottleneck,
    inProgress: working.filter((v) => v.stage !== "idea").length,
    ready: videos.filter((v) => v.readyAt && !v.postedAt).length,
    stuck: stages.reduce((s, x) => s + x.stuck, 0),
    next: working
      .filter((v) => v.stage !== "idea")
      .sort((a, b) => STAGE_IDS.indexOf(b.stage) - STAGE_IDS.indexOf(a.stage) || a.stageChangedAt - b.stageChangedAt)
      .slice(0, 5),
  };
}

export function stuckVideos(now = Date.now()) {
  return listVideos().filter((v) => v.stage !== "idea" && !v.postedAt && !v.readyAt && now - v.stageChangedAt >= STUCK_DAYS * DAY);
}
