import { NextResponse, type NextRequest } from "next/server";
import { uploadByToken } from "@/lib/server/videos";
import { contentTypeOf, putFile } from "@/lib/server/storage";
import { ensureJobs } from "@/lib/server/jobs";

// The upload link itself is the permission: long, random, single-use and
// short-lived. It stores the file; finishing the upload makes the version.
export async function PUT(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  ensureJobs();
  const { token } = await ctx.params;
  let upload;
  try {
    upload = uploadByToken(token);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
  if (upload.used_at) return NextResponse.json({ error: "This upload was already finished." }, { status: 409 });
  if (!req.body) return NextResponse.json({ error: "Send the file as the request body." }, { status: 400 });
  const size = Number(req.headers.get("content-length")) || undefined;
  try {
    await putFile(upload.file_key, req.body, contentTypeOf(upload.file_key), size);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, uploadId: token, next: "Now finish the upload." });
}
