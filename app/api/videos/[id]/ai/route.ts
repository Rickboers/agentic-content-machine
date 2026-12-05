import { api } from "@/lib/server/api";
import { writeScript } from "@/lib/server/ai";

// Draft the script, or revise it to handle the open comments.
export const POST = api<{ id: string }>(async (_req, { params }) => writeScript(params.id));
