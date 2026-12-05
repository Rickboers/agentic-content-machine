# Agents: MCP and REST

Any AI agent can work in the machine: read the Feed, write and revise scripts, answer comments, upload edit versions and notify you. It connects over the [Model Context Protocol](https://modelcontextprotocol.io) (MCP) or plain REST, with a token you control.

## 0. Quick ways

**One command.** In the app's folder: `npm run connect -- --claude` makes a token and adds the server to Claude Code for every folder. `--cursor` adds it to Cursor, `--folder <dir>` writes that folder's `.mcp.json`, and no flag prints the address, a token and configs for any other client. With Docker: `docker compose exec app node scripts/connect.mjs`, then run the printed command on your computer.

**No token on your own computer.** With no password set, an agent on the same computer can use just `http://localhost:3000/api/mcp`. This is only allowed for requests addressed to localhost that don't come from a web page (no Origin or Sec-Fetch-Site header, JSON body), so websites you visit can't use it. This repo's `.mcp.json` connects agents working in it this way, as `content-machine-local`.

**In the app.** Home → Get set up → Connect your AI agent shows ready configs; Settings → Agents makes and revokes tokens.

### A pre-connected editing folder

Home → Get set up → **Set up your editing folder** makes a setup command for the folder where you edit. Paste it in a terminal there: it writes `AGENTS.md` (the editing workflow) and `.mcp.json` (this app's address and a token just for that folder), and keeps `.mcp.json` out of git. Claude Code reads `.mcp.json` by itself and asks once to allow the `content-machine` server; after that the agent is connected and knows what to do. Other clients can use the same address and token.

## 1. Make a token

**Settings → Agents → Create token**, with a name (for example "Claude Code on my Mac"). Copy it; it's shown once. Make one per agent or folder, so you can revoke each on its own; making one with the same name replaces it. The same token works for MCP and REST.

The server address is your app address plus `/api/mcp`, for example `https://content.your-tailnet.ts.net/api/mcp`. The agent must be able to reach that address (see [private-access.md](private-access.md)).

## 2. Add it to your client

The server speaks MCP over Streamable HTTP with a bearer token. Replace `<url>` and `<token>`.

**Claude Code**

```bash
claude mcp add --transport http content-machine <url> --header "Authorization: Bearer <token>"
```

**Cursor** (`~/.cursor/mcp.json`) and most JSON-configured clients

```json
{
  "mcpServers": {
    "content-machine": {
      "url": "<url>",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`)

```json
{
  "servers": {
    "content-machine": {
      "type": "http",
      "url": "<url>",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

**Codex CLI** (`~/.codex/config.toml`), with the token in an environment variable

```toml
[mcp_servers.content-machine]
url = "<url>"
bearer_token_env_var = "CONTENT_MACHINE_TOKEN"
```

**Gemini CLI** (`~/.gemini/settings.json`)

```json
{
  "mcpServers": {
    "content-machine": {
      "httpUrl": "<url>",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

**Claude Desktop and other clients that only run local (stdio) servers**: bridge with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote).

```json
{
  "mcpServers": {
    "content-machine": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "<url>", "--header", "Authorization:${AUTH}"],
      "env": { "AUTH": "Bearer <token>" }
    }
  }
}
```

Client config formats change; if one of these doesn't work, check your client's docs for "remote HTTP MCP server with headers".

## 3. What an agent can do

| Tool | What it does |
| --- | --- |
| `get_setup_status` | What's set up, live checks of TikHub (with balance), the optional keys and the bucket, and what to do next. |
| `save_data_key` | Save the data provider's key (TikHub by default; write-only, never read back). |
| `configure_storage` | Use a Cloudflare R2 (or other S3) bucket for edit files; tested before saving. |
| `update_settings`, `set_own_account` | Posting goal, time zone, niche, check-in times; the owner's own accounts for Growth. |
| `get_overview` | Start here: posting against the goal, the pipeline and bottleneck, the week's Feed outliers, followers. |
| `list_videos`, `get_video` | The board, and one video in full: script, notes, post package, script versions, edit versions, every comment. |
| `create_video`, `update_video` | Add a video; change its title, format, script, notes or post package. A new script is saved as a version automatically. |
| `move_video`, `set_video_status` | Move between stages; mark ready, posted or archived. |
| `save_script_version` | Snapshot the script with a note. |
| `add_comment`, `resolve_comment` | Comment on script words or a moment in an edit version; reply to and resolve comments. |
| `start_upload`, `finish_upload` | Upload a render as the next edit version (or a thumbnail). Returns the review link. |
| `list_feed`, `add_feed_post_to_ideas` | Posts from followed creators with views, engagement and how they did against usual; turn one into an idea. |
| `list_creators`, `follow_creator`, `unfollow_creator` | Manage who the Feed follows. |
| `get_growth` | Your own accounts: followers, views, engagement, recent posts. |
| `send_notification` | Ping you on the bell and your phone. |

Agents can save provider keys and bucket settings (to set things up) but can never read them back. They can't post to social media, change the password or the agent token, download backups, or delete videos and edit versions. Script rewrites and uploads always become new versions, so you can roll back.

### Uploading an edit

```
start_upload { video_id, filename: "my-video-v3.mp4" }
  → { uploadId, url, curl: "curl -f -X PUT -H 'content-type: video/mp4' --upload-file my-video-v3.mp4 '<url>'" }
run the curl command
finish_upload { upload_id, note: "Cut the pause at 0:12, louder music", duration_seconds: 41.2, width: 1080, height: 1920 }
  → { version: 3, reviewLink: "https://…/videos/<id>?tab=edit&v=3" }
```

The upload URL works once, for six hours, for any file size. With S3/R2 storage it points straight at your bucket.

For an editing folder on your computer, start from [templates/editing-folder/AGENTS.md](../templates/editing-folder/AGENTS.md).

### Good prompts

- "What's taking off in my Feed this week? Add three video ideas with a hook and why each should work now." (Schedule it to get ideas every morning.)
- "Write the script for 'X'. Use its source post for the angle, not the words."
- "Work through the open comments on 'X' and resolve them."
- "Edit raw/take2.mov into a 40-second short for 'X' and upload it."
- "Write the captions for every platform on 'X' and mark it ready to post."

## REST API

Every page uses the same JSON API, and the agent token works on it with `Authorization: Bearer <token>`. The main routes:

| Method and path | |
| --- | --- |
| `GET /api/overview` | Everything Home shows |
| `GET /api/status` | Posting status and unread notifications |
| `GET /api/videos` · `POST /api/videos` | List (`?archived=1`) · create `{ title, format, stage, notes, script, sourceUrl }` |
| `GET` `PATCH` `DELETE /api/videos/:id` | Read in full · update `{ title, format, script, notes, post }` · delete |
| `POST /api/videos/:id/move` | `{ to: "idea" \| "script" \| "film" \| "edit" \| "post" \| "next" \| "back" }` |
| `POST /api/videos/:id/status` | `{ ready, posted, archived }` |
| `GET` `POST /api/videos/:id/script-versions` | List · save `{ note }` or restore `{ restore: versionId }` |
| `GET` `POST /api/videos/:id/comments` | List · add `{ body, target, versionId, atSeconds, quote }` |
| `PATCH` `DELETE /api/comments/:id` | `{ body, reply, resolved }` |
| `POST /api/videos/:id/uploads` | Start `{ kind: "edit" \| "thumbnail", name }`, then finish `{ finish: uploadId, note, duration, width, height }` |
| `PUT /api/upload/:uploadId` | The file itself (no token needed; the id is the permission) |
| `DELETE /api/edit-versions/:id` | Delete a version |
| `GET /api/feed` | `?days=&platform=&sort=latest\|views\|ratio\|engagement&q=` |
| `POST /api/feed/creators` · `DELETE /api/feed/creators/:id` | Follow `{ profile }` · unfollow |
| `POST /api/feed/to-idea` | `{ postId }` |
| `GET /api/growth` | `?days=30` |
| `GET` `POST /api/notifications` | List · mark all read |

Errors come back as `{ "error": "…" }` with a 4xx or 5xx status.
