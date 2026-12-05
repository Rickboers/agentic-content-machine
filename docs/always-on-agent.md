# An always-on agent (optional)

The app has no AI of its own. Your agent does the thinking over MCP ([agents.md](agents.md)). Usually that's the agent you're already chatting with, and that's all most people need.

If you want work to happen while you're away, like three ideas waiting every morning, schedule your agent. Pick the lightest option that fits.

## 1. Schedule it in the app you already use

If your agent app has scheduled tasks (Claude Desktop, Claude Code routines, ChatGPT tasks or similar), add one that runs every morning with the content machine connected:

> Look at what's beating its usual in my content machine's Feed this week and at my own best posts. Add three video ideas with a hook and why each should work now. Don't repeat ideas already on my board.

Nothing to install, but it usually needs your computer on, or your account's cloud agents.

## 2. A scheduled agent on your server (24/7)

For a server that's always on, run Claude Code in headless mode from cron. It uses a long-lived token from your Claude subscription instead of an API key.

1. Install Claude Code on the server, then run `claude setup-token` and copy the token it prints. It's a secret: keep it out of chats and commits.
2. Save the MCP config next to the app, for example `~/content-machine-agent/mcp.json`. Use an agent token from **Settings → Agents**, and set the file to private (`chmod 600`):

   ```json
   {
     "mcpServers": {
       "content-machine": {
         "type": "http",
         "url": "http://localhost:3000/api/mcp",
         "headers": { "Authorization": "Bearer <agent token>" }
       }
     }
   }
   ```

3. Save the script below as `~/content-machine-agent/daily-ideas.sh`, put the setup token in `~/content-machine-agent/.env` as `CLAUDE_CODE_OAUTH_TOKEN=...` (also `chmod 600`), and make the script executable:

   ```bash
   #!/usr/bin/env bash
   set -euo pipefail
   cd "$(dirname "$0")"
   set -a; source ./.env; set +a
   claude -p "Look at what's beating its usual in my content machine's Feed this week and at my own best posts. Add three video ideas with a hook and why each should work now. Don't repeat ideas already on my board. Then send me one notification listing them." \
     --mcp-config mcp.json --strict-mcp-config \
     --allowedTools "mcp__content-machine__*"
   ```

4. Run it once by hand to check, then schedule it with `crontab -e`, for example every day at 08:00:

   ```
   0 8 * * * $HOME/content-machine-agent/daily-ideas.sh >> $HOME/content-machine-agent/log.txt 2>&1
   ```

The agent can only use the content machine's tools (`--strict-mcp-config` plus the allowed-tools pattern), and everything it writes is versioned or marked as a suggestion. The same pattern works for other jobs, like "work through the open comments on every script" each night.

## 3. With an API key

Agents that run on the Anthropic API (or another provider's) work the same way. Give them the MCP server and a schedule. That's pay per use, and only worth it if you're already building on the API.
