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

const FILES_DIR = path.join(DATA_DIR, "files");

const s3 = (() => {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return {
    bucket: S3_BUCKET,
    base: `${S3_ENDPOINT.replace(/\/$/, "")}/${S3_BUCKET}`,
    client: new AwsClient({
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
      service: "s3",
      region: process.env.S3_REGION || "auto",
    }),
  };
})();

export const storageKind = () => (s3 ? "s3" : "local");

/** Keys are made by the app only: letters, digits, dashes, dots and slashes. */
export function safeKey(key: string) {
  if (!/^[\w.\-/]+$/.test(key) || key.includes("..") || key.startsWith("/")) throw Error("Bad file key");
  return key;
}
const localPath = (key: string) => path.join(FILES_DIR, safeKey(key));
const objectUrl = (key: string) => `${s3!.base}/${safeKey(key).split("/").map(encodeURIComponent).join("/")}`;

export function fileName(name: string) {
  const clean = name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return (clean || "file").slice(-80);
}

/** Save a stream or buffer under a key. */
export async function putFile(key: string, data: ReadableStream<Uint8Array> | Buffer, contentType: string, size?: number) {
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
  if (s3) {
    await s3.client.fetch(objectUrl(key), { method: "DELETE" }).catch(() => null);
    return;
  }
  await fsp.rm(localPath(key), { force: true });
}

/** A short-lived link straight to the bucket, or null for local files. */
export async function signedGet(key: string, seconds = 3600) {
  if (!s3) return null;
  const url = new URL(objectUrl(key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await s3.client.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return signed.url;
}

/** Where an agent or script can PUT a file: the bucket directly, or this app. */
export async function signedPut(key: string, contentType: string, seconds = 7200) {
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

/** App address of a stored file. */
export const fileUrl = (key: string) => `/api/files/${key}`;
