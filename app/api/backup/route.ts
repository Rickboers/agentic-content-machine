import fs from "node:fs/promises";
import path from "node:path";
import { backup } from "node:sqlite";
import { api, ownerOnly } from "@/lib/server/api";
import { DATA_DIR, db } from "@/lib/server/db";

// A consistent copy of the database (media files are not included).
export const GET = api(async (_req, { who }) => {
  ownerOnly(who);
  const file = path.join(DATA_DIR, `backup-${Date.now()}.db`);
  await backup(db(), file);
  const data = await fs.readFile(file);
  await fs.rm(file, { force: true });
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": "application/vnd.sqlite3",
      "content-disposition": `attachment; filename="content-machine-${new Date().toISOString().slice(0, 10)}.db"`,
    },
  });
});
