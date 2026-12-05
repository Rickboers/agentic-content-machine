import { api, HttpError } from "@/lib/server/api";
import { generateIdeas } from "@/lib/server/ai";

let running = false;
export const POST = api(async () => {
  if (running) throw new HttpError(409, "Already thinking of ideas.");
  running = true;
  try {
    return { videos: await generateIdeas() };
  } finally {
    running = false;
  }
});
