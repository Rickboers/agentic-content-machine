import { db } from "@/lib/server/db";
import { ensureJobs } from "@/lib/server/jobs";

export function GET() {
  ensureJobs();
  db().prepare("SELECT 1").get();
  return Response.json({ ok: true });
}
