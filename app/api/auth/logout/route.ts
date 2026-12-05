import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, endSession } from "@/lib/server/auth";
import { api } from "@/lib/server/api";

export const POST = api(async (req: NextRequest) => {
  endSession(req.cookies.get(COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
});
