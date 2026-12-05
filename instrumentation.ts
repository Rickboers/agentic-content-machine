// Start the background jobs when the server boots, not on the first request.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureJobs } = await import("./lib/server/jobs");
    ensureJobs();
  }
}
