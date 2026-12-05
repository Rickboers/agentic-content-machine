import { api } from "@/lib/server/api";
import { internal } from "@/lib/server/settings";

// Marks "Set up your editing folder" done once the starter AGENTS.md was taken.
export const POST = api(() => {
  internal.set("setup.editing", Date.now());
  return { ok: true };
});
