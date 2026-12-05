import { z } from "zod";
import { api, bad, body } from "@/lib/server/api";
import { s3Config, saveS3Config, testS3 } from "@/lib/server/storage";

// Bucket settings (Cloudflare R2 or any S3-compatible storage). They're tested
// before saving. Values set in the environment win and can't be changed here.
const Config = z.object({
  endpoint: z.string().regex(/^https?:\/\/\S+$/i, "An http(s) address"),
  bucket: z.string().min(3).max(63),
  accessKeyId: z.string().min(8),
  secretAccessKey: z.string().min(16),
  region: z.string().optional(),
});

export const GET = api(() => {
  const c = s3Config();
  return c ? { source: c.source, endpoint: c.endpoint, bucket: c.bucket } : { source: null };
});

export const POST = api(async (req) => {
  if (s3Config()?.source === "env") throw bad("Storage is set in the environment (.env); change it there.");
  const c = Config.parse(await body(req));
  await testS3(c).catch((e: Error) => {
    throw bad(e.message);
  });
  saveS3Config(c);
  return { source: "saved", endpoint: c.endpoint, bucket: c.bucket };
});

export const DELETE = api(() => {
  if (s3Config()?.source === "env") throw bad("Storage is set in the environment (.env); change it there.");
  saveS3Config(null);
  return { source: null };
});
