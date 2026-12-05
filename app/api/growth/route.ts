import { api } from "@/lib/server/api";
import { growthSummary } from "@/lib/server/growth";

export const GET = api((req) => growthSummary(Math.min(365, Math.max(7, Number(req.nextUrl.searchParams.get("days") ?? 30)))));
