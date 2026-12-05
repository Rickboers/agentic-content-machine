import { api } from "@/lib/server/api";
import { runChecks } from "@/lib/server/checks";

// What's set up, what works, and what to do next. Used by Settings and agents.
export const GET = api(() => runChecks());
