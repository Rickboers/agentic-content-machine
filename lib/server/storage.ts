// Media files: video versions, thumbnails and kept feed pictures. They live on
// the data volume by default, or in any S3-compatible bucket (Cloudflare R2,
// Backblaze B2, AWS S3, MinIO) when the S3_* variables are set.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { AwsClient } from "aws4fetch";
import { DATA_DIR } from "./db";
import { internal } from "./settings";

const FILES_DIR = path.join(DATA_DIR, "files");

export type S3Config = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; region?: string };

/** The bucket settings: from S3_* in the environment, or saved in Settings. */
export function s3Config(): (S3Config & { source: "env" | "saved" }) | null {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION } = process.env;
  if (S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY)
    return { endpoint: S3_ENDPOINT, bucket: S3_BUCKET, accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION, source: "env" };
  const saved = internal.get<S3Config>("storage.s3");
  return saved ? { ...saved, source: "saved" } : null;
}

function makeClient(c: S3Config) {
  return {
    bucket: c.bucket,
    base: `${c.endpoint.replace(/\/$/, "")}/${c.bucket}`,
    client: new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, service: "s3", region: c.region || "auto" }),
  };
}

let cached: { key: string; client: ReturnType<typeof makeClient> | null } | null = null;
function bucket() {
  const c = s3Config();
  const key = c ? `${c.endpoint}|${c.bucket}|${c.accessKeyId}|${c.secretAccessKey}|${c.region}` : "";
  if (!cached || cached.key !== key) cached = { key, client: c ? makeClient(c) : null };
  return cached.client;
}

/** Save bucket settings from the app (environment variables still win). */
export function saveS3Config(c: S3Config | null) {
  if (c) internal.set("storage.s3", c);
  else internal.delete("storage.s3");
  cached = null;
}

/** Write, read back and delete a tiny file, to prove the bucket settings work. */
export async function testS3(c: S3Config) {
  const b = makeClient(c);
  const url = `${b.base}/acm-check-${Date.now()}.txt`;
  const put = await b.client.fetch(url, { method: "PUT", body: "ok", headers: { "content-type": "text/plain" } }).catch((e: Error) => e);
  if (put instanceof Error) throw Error(`Can't reach the bucket: ${put.message}`);
  if (!put.ok) throw Error(put.status === 403 ? "The bucket refused the keys (403). Check the token has Object Read & Write on this bucket." : put.status === 404 ? "Bucket not found (404). Check the endpoint and bucket name." : `The bucket refused the test file (${put.status}).`);
  const got = await b.client.fetch(url);
  if (!got.ok || (await got.text()) !== "ok") throw Error("Wrote a test file but couldn't read it back.");
  await b.client.fetch(url, { method: "DELETE" });
}

export const storageKind = () => (bucket() ? "s3" : "local");

/** Keys are made by the app only: letters, digits, dashes, dots and slashes. */
export function safeKey(key: string) {
  if (!/^[\w.\-/]+$/.test(key) || key.includes("..") || key.startsWith("/")) throw Error("Bad file key");
  return key;
}
const localPath = (key: string) => path.join(FILES_DIR, safeKey(key));
const objectUrl = (key: string) => `${bucket()!.base}/${safeKey(key).split("/").map(encodeURIComponent).join("/")}`;

export function fileName(name: string) {
  const clean = name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return (clean || "file").slice(-80);
}

/** Save a stream or buffer under a key. */
export async function putFile(key: string, data: ReadableStream<Uint8Array> | Buffer, contentType: string, size?: number) {
  const s3 = bucket();
  if (s3) {
    const headers: Record<string, string> = { "content-type": contentType, "x-amz-content-sha256": "UNSIGNED-PAYLOAD" };
    if (size != null) headers["content-length"] = String(size);
    const signed = await s3.client.sign(objectUrl(key), { method: "PUT", headers, body: data as BodyInit });
    const res = await fetch(signed, { duplex: "half" } as RequestInit);
    if (!res.ok) throw Error(`Storage refused the file (${res.status}).`);
    return;
  }
  const file = localPath(key);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.part`;
  if (Buffer.isBuffer(data)) await fsp.writeFile(tmp, data);
  else await pipeline(Readable.fromWeb(data as import("node:stream/web").ReadableStream), fs.createWriteStream(tmp));
  await fsp.rename(tmp, file);
}

export async function fileSize(key: string): Promise<number | null> {
  const s3 = bucket();
  if (s3) {
    const res = await s3.client.fetch(objectUrl(key), { method: "HEAD" });
    return res.ok ? Number(res.headers.get("content-length")) : null;
  }
  try {
    return (await fsp.stat(localPath(key))).size;
  } catch {
    return null;
  }
}

export async function deleteFile(key: string | null | undefined) {
  if (!key) return;
  const s3 = bucket();
  if (s3) await s3.client.fetch(objectUrl(key), { method: "DELETE" }).catch(() => null);
  // Files saved before a bucket was set up stay on disk; remove those too.
  await fsp.rm(localPath(key), { force: true });
}

/** A short-lived link straight to the bucket, or null for local files. */
export async function signedGet(key: string, seconds = 3600) {
  const s3 = bucket();
  if (!s3) return null;
  const url = new URL(objectUrl(key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await s3.client.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return signed.url;
}

/** Where an agent or script can PUT a file: the bucket directly, or this app. */
export async function signedPut(key: string, contentType: string, seconds = 7200) {
  const s3 = bucket();
  if (!s3) return null;
  const url = new URL(objectUrl(key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await s3.client.sign(url.toString(), {
    method: "PUT",
    headers: { "content-type": contentType },
    aws: { signQuery: true },
  });
  return signed.url;
}

/** Serve a local file with Range support, so video scrubbing works. */
export async function serveLocal(key: string, range: string | null, contentType: string) {
  const file = localPath(key);
  let stat: fs.Stats;
  try {
    stat = await fsp.stat(file);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const headers: Record<string, string> = {
    "content-type": contentType,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=31536000, immutable",
  };
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : stat.size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : stat.size - 1;
    start = Math.max(0, start);
    end = Math.min(stat.size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${stat.size}` } });
    const stream = fs.createReadStream(file, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${stat.size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, {
    headers: { ...headers, "content-length": String(stat.size) },
  });
}

export function contentTypeOf(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  return (
    {
      mp4: "video/mp4",
      mov: "video/quicktime",
      m4v: "video/x-m4v",
      webm: "video/webm",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      gif: "image/gif",
    }[ext ?? ""] ?? "application/octet-stream"
  );
}

/** A file saved on disk before a bucket was set up. */
export async function hasLocal(key: string) {
  try {
    await fsp.access(localPath(key));
    return true;
  } catch {
    return false;
  }
}

/** App address of a stored file. */
export const fileUrl = (key: string) => `/api/files/${key}`;
