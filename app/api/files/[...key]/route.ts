import { NextResponse, type NextRequest } from "next/server";
import { caller } from "@/lib/server/api";
import { contentTypeOf, hasLocal, safeKey, serveLocal, signedGet, storageKind } from "@/lib/server/storage";

// Media is private: only the signed-in owner (or an agent token) can open it.
export async function GET(req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  if (!caller(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { key: parts } = await ctx.params;
  let key: string;
  try {
    key = safeKey(parts.map(decodeURIComponent).join("/"));
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  // With a bucket, files go there; ones saved on disk before it was set up still show.
  if (storageKind() === "s3" && !(await hasLocal(key))) {
    const url = await signedGet(key);
    return NextResponse.redirect(url!, { status: 302, headers: { "cache-control": "private, max-age=600" } });
  }
  const res = await serveLocal(key, req.headers.get("range"), contentTypeOf(key));
  if (req.nextUrl.searchParams.get("download") === "1")
    res.headers.set("content-disposition", `attachment; filename="${key.split("/").pop()}"`);
  return res;
}
