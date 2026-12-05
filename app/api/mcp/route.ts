import { NextResponse, type NextRequest } from "next/server";
import { agentTokenValid } from "@/lib/server/auth";
import { appUrl, localAgent } from "@/lib/server/api";
import { callTool, toolList } from "@/lib/server/tools";
import { ensureJobs } from "@/lib/server/jobs";

// MCP over Streamable HTTP (JSON responses, no sessions). Any MCP client can
// connect with: URL https://<your-host>/api/mcp, header Authorization: Bearer <token>.
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS = `Agentic Content Machine: the owner's content pipeline. Videos move idea → script → film → edit → post.
Start with get_overview. To improve a script: get_video, read the open comments, update_video with the new script (it is versioned automatically), then resolve_comment with a one-line reply for each.
To deliver an edit: start_upload, PUT the file to the URL, finish_upload, then give the owner the reviewLink.
Find ideas with list_feed (sort ratio = posts beating their creator's usual). Never mark a video posted unless the owner says so. Nothing here posts to social media.`;

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

// Agents only: a bearer token from Settings → Agents, or (no password, same
// computer) just the address; see localAgent.
function authorized(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return agentTokenValid(auth.slice(7).trim());
  return localAgent(req);
}

async function handle(msg: Rpc, req: NextRequest) {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return reply({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "agentic-content-machine", title: "Agentic Content Machine", version: "0.1.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: toolList() });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      try {
        const out = await callTool(name, msg.params?.arguments, { baseUrl: appUrl(req) });
        return reply({ content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out && typeof out === "object" && !Array.isArray(out) ? out : { result: out } });
      } catch (e) {
        const message = e instanceof Error ? ("issues" in e ? `Invalid arguments: ${e.message}` : e.message) : String(e);
        return reply({ content: [{ type: "text", text: message }], isError: true });
      }
    }
    case "resources/list":
      return reply({ resources: [] });
    case "prompts/list":
      return reply({ prompts: [] });
    default:
      return msg.method.startsWith("notifications/") ? null : fail(-32601, `Unknown method ${msg.method}`);
  }
}

export async function POST(req: NextRequest) {
  ensureJobs();
  if (!authorized(req))
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Add the header Authorization: Bearer <token> (make one in Settings → Agents)." } },
      { status: 401, headers: { "www-authenticate": 'Bearer realm="acm"' } },
    );
  let payload: Rpc | Rpc[];
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }
  const batch = Array.isArray(payload) ? payload : [payload];
  const results = (await Promise.all(batch.map((m) => handle(m, req)))).filter(Boolean);
  if (!results.length) return new Response(null, { status: 202 });
  return NextResponse.json(Array.isArray(payload) ? results : results[0]);
}

export function GET() {
  return new Response("This MCP server answers POST requests only (no server-sent stream).", { status: 405, headers: { allow: "POST" } });
}
export function DELETE() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
