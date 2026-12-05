import { api } from "@/lib/server/api";
import { overview } from "@/lib/server/overview";

export const GET = api(() => overview());
