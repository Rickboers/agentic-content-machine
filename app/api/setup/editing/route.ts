import { api, appUrl } from "@/lib/server/api";
import { newAgentToken } from "@/lib/server/auth";
import { internal } from "@/lib/server/settings";
import { EDITING_AGENTS_MD } from "@/lib/editing-agents";

// Everything an editing folder needs to start connected: AGENTS.md, and
// .mcp.json with this app's address and a token of its own (made fresh each
// time, replacing the last "Editing folder" token), plus a terminal command
// that writes both. Owner only, since it makes a token.
export const POST = api((req, { who }) => {
  if (who !== "owner") return Response.json({ error: "Only the owner can set this up." }, { status: 403 });
  const url = `${appUrl(req)}/api/mcp`;
  const token = newAgentToken("Editing folder");
  const mcpJson = `${JSON.stringify({ mcpServers: { "content-machine": { type: "http", url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2)}\n`;
  const agentsMd = EDITING_AGENTS_MD.replace("## Content Machine\n", `## Content Machine\n\nAddress: ${appUrl(req)}\n`);
  const command = [
    "mkdir -p raw assets work renders",
    "cat > AGENTS.md <<'ACM_EOF'",
    agentsMd.trimEnd(),
    "ACM_EOF",
    "cat > .mcp.json <<'ACM_EOF'",
    mcpJson.trimEnd(),
    "ACM_EOF",
    "chmod 600 .mcp.json",
    // Claude Code reads CLAUDE.md; this makes it load AGENTS.md too.
    "[ -f CLAUDE.md ] || echo '@AGENTS.md' > CLAUDE.md",
    "grep -qsx '.mcp.json' .gitignore || echo '.mcp.json' >> .gitignore",
    'echo "Content Machine: this folder is connected. Open your agent here (for example: claude)."',
  ].join("\n");
  internal.set("setup.editing", Date.now());
  return { agentsMd, mcpJson, command, url };
});
