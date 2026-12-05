import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { secretSource, setSecret } from "@/lib/server/settings";

// Save or clear an API key. Keys never come back out; only whether one is set.
const Keys = z.object({ name: z.enum(["tikhub", "youtube", "anthropic"]), value: z.string().max(500).nullable() });
export const POST = api(async (req, { who }) => {
  if (who !== "owner") return Response.json({ error: "Only the owner can change keys." }, { status: 403 });
  const k = Keys.parse(await body(req));
  setSecret(k.name, k.value);
  return { [k.name]: secretSource(k.name) };
});
