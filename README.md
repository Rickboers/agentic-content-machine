<p align="center"><img src="public/icon.svg" width="96" alt=""></p>

# Agentic Content Machine

A self-hosted home for making short and long videos, built for one creator and the AI agents that help them.

Find ideas in what's already working, write and improve scripts with comments and versions, review every cut of your edit moment by moment, package each post, and keep yourself honest with a posting goal that's always on screen. Any AI agent that speaks MCP (Claude, ChatGPT, Cursor, Codex, Gemini and others) can do the work alongside you.

![Home](docs/screenshots/home.png)

## What's inside

| | |
| --- | --- |
| **Home** | Today's goal as rings, your week, what's closest to going out, new ideas, followers, and the posts taking off in your niche. First-run setup lives here too. |
| **Videos** | One board from Ideas → Script → Film → Edit → Post. Each video has a **Script** (versions and line comments), an **Edit** (every render as a numbered version, with comments pinned to moments in the video) and a **Post** (captions, titles and a thumbnail for each platform, with copy buttons). |
| **Feed** | Follow the creators you learn from on Instagram, TikTok, YouTube and X. Every post shows how it did against that creator's usual, so real outliers stand out. One tap turns a post into an idea. |
| **Growth** | Your own accounts, checked daily: followers, views, engagement rate, and every post with its numbers. |
| **Accountability** | A status bar on every screen (shorts today, long videos this week), a streak, check-in notifications when you're behind, and push notifications on your phone. |
| **Agents** | A built-in MCP server and REST API. The AI you already use (Claude, ChatGPT, Cursor, Codex…) suggests ideas from your Feed, writes and fixes scripts from your comments, and uploads new edit versions. No AI key needed in the app. |

**It doesn't post for you.** You post by hand from the Post tab, which has everything ready to copy and download. Automatic posting and scheduling aren't built; they're a possible future addition.

| Videos | A video's edit, with moment comments |
| --- | --- |
| ![Videos](docs/screenshots/videos.png) | ![Edit review](docs/screenshots/edit.png) |
| **Feed** | **Growth** |
| ![Feed](docs/screenshots/feed.png) | ![Growth](docs/screenshots/growth.png) |

On your phone it's an app: add it to your Home Screen for a tab bar, dark mode and push notifications.

<img src="docs/screenshots/phone-home.png" alt="Home on a phone, in dark mode" width="300">

## Set it up with your AI

The setup is written for AI agents to follow: **[SETUP.md](SETUP.md)** is a step-by-step runbook with a check after every step, `npm run doctor` verifies everything, and once the app runs, agents finish the setup over MCP. Give your agent one of these:

- **Claude Code, Codex or any terminal agent:** "Clone https://github.com/Rickboers/agentic-content-machine and follow its SETUP.md to set it up on this computer. Ask me before you create accounts or pay for anything, and never show my keys in the chat."
- **Claude in Chrome, a ChatGPT agent, or any browser agent:** "Open https://github.com/Rickboers/agentic-content-machine/blob/main/SETUP.md and do the browser parts with me: the TikHub key and the Cloudflare R2 bucket. Then paste them into my Content Machine at http://localhost:3000 under Settings → Data source and Settings → Storage."
- **An agent already connected over MCP:** "Run get_setup_status on my content machine and finish the setup with me."

## Quick start (Docker)

You need Docker with Compose v2.24 or newer.

```bash
git clone https://github.com/Rickboers/agentic-content-machine.git
cd agentic-content-machine
cp .env.example .env        # optional: add keys now, or later in Settings
docker compose up -d
```

Open <http://localhost:3000>, choose a password (or **Skip, no password** when it only runs on your own computer), and follow **Get set up** on Home. Everything is stored in `./data` (one SQLite database plus your media files).

The app only listens on `127.0.0.1`. To use it from your phone, reach it privately (next section). Don't open the port to the internet.

## Where to run it

It runs anywhere Docker or Node runs. Pick by how you work:

- **Your own computer (simplest).** Everything stays on your machine, and an AI agent editing videos on that same computer talks to it at `http://localhost:3000`. Background checks and notifications only run while the computer is awake and the app is running.
- **A small server (Hetzner, any VPS, a home server).** Always on, so daily checks and check-ins never miss, and you reach it from your phone and laptop through Tailscale. Around 1 GB of memory is plenty.

**On your own computer without Docker** (Node 22.13 or newer):

```bash
git clone https://github.com/Rickboers/agentic-content-machine.git
cd agentic-content-machine
npm install
npm run build
npm start          # http://localhost:3000, data in ./data
```

With Docker Desktop (Mac or Windows), use the same `docker compose up -d` as above. To use it from your phone too, install Tailscale on the computer and run `tailscale serve --bg 3000` (details in [docs/private-access.md](docs/private-access.md)). To start it at login, see [Keep it running](docs/private-access.md#keep-it-running-on-your-computer).

## Keep it private

This is a single-person app holding your drafts and keys, so it should only be reachable by you. Pick one:

- **Tailscale (recommended).** Your server and phone join your private network and you get a real HTTPS address, which push notifications need. Either run `tailscale serve --bg 3000` on the host, or use the sidecar: `TS_AUTHKEY=tskey-auth-... docker compose -f docker-compose.yml -f docker-compose.tailscale.yml up -d`.
- **SSH tunnel.** `ssh -N -L 3000:localhost:3000 you@your-server`, then open <http://localhost:3000> on your computer. Nothing to install; works well for a laptop.
- **Cloudflare Tunnel with Cloudflare Access**, or your own **WireGuard/VPN**, if you already use them.

Step-by-step instructions, phone setup and push notification notes: [docs/private-access.md](docs/private-access.md).

## Credentials

**Everything is optional.** With no keys at all, the board, scripts, edits (stored and played locally), comments, packaging, goals and agents all work.

**TikHub is the one key, and only for Feed and Growth.** It reads all four platforms. Already pay for another social data API? Add it as a provider instead ([docs/providers.md](docs/providers.md); an AI agent can write it). There's no AI key either: AI comes from your own agent over MCP. Want it working 24/7, like ideas every morning? Schedule it ([docs/always-on-agent.md](docs/always-on-agent.md)); optional.

| Key | Needed? | What it adds | Cost | Where |
| --- | --- | --- | --- | --- |
| `TIKHUB_API_KEY` | Optional; only for Feed and Growth | Public posts, numbers and followers on Instagram, TikTok, YouTube and X. No logins to your accounts. | Pay as you go, about $0.001 per check; following 20 creators, checked twice a day, is roughly $1 to $4 a month | [tikhub.io](https://tikhub.io) |
| `S3_*` (four values) | Optional; only worth it on a server with little disk | Keep edit versions and pictures in a Cloudflare R2 bucket (or B2, S3, MinIO) instead of on disk. Running it on your own computer? Not needed: edits are stored locally, play in the editor, and agents upload there too. Can also be set in Settings → Storage. | R2: free tier, no download fees | [Cloudflare R2](https://dash.cloudflare.com) (steps in [SETUP.md](SETUP.md#6-cloudflare-r2-for-edit-files-recommended-for-editing)) |
| `TS_AUTHKEY` | Only for the Tailscale sidecar | | Free for personal use | [Tailscale admin](https://login.tailscale.com/admin/settings/keys) |

Keys and the bucket can go in `.env` or be saved in **Settings** (or by your agent over MCP); a value in `.env` always wins. Check them all with **Settings → Connections** or `npm run doctor`. Your own AI agents don't need any of these: they connect with an agent token you make in **Settings → Agents**. Push notification keys are generated on first start. See [.env.example](.env.example) for every option.

## Connect your AI agent (MCP)

Your agent works in the app over MCP: it reads the Feed, writes and fixes scripts, answers comments, uploads edit versions and pings you. It sets itself up:

**One command (any agent's terminal, or yours).** In the app's folder: `npm run connect -- --claude` adds it to Claude Code for every folder (`--cursor` for Cursor, `--folder <dir>` writes a `.mcp.json` there, nothing prints the configs for any other client). With Docker: `docker compose exec app node scripts/connect.mjs`, then run the command it prints.

**On your own computer with no password,** an agent on the same computer needs no token at all: the address `http://localhost:3000/api/mcp` is enough. Agents working inside this repo pick that up from its `.mcp.json`.

Or:

**A ready editing folder.** Home → Get set up → **Set up your editing folder** gives you one command to paste in the folder where you edit. It writes `AGENTS.md` (how to edit and deliver versions) and `.mcp.json` (this app's address and a token for that folder). Start Claude Code there, allow the `content-machine` server once, and it's connected and knows the workflow.

**In the app.** Home → Get set up → **Connect your AI agent** makes a token and shows ready configs to copy. Or make one in **Settings → Agents** (one per agent, each revocable), then add the server. For Claude Code:

```bash
claude mcp add --transport http content-machine https://<your-address>/api/mcp \
  --header "Authorization: Bearer <token>"
```

Configs for Cursor, Codex, VS Code, Gemini CLI and Claude Desktop, the full tool list and the REST API: [docs/agents.md](docs/agents.md).

The editing folder's AGENTS.md is also in the repo: [templates/editing-folder/AGENTS.md](templates/editing-folder/AGENTS.md).

## How to use it

The whole loop, from an idea you spotted to a posted video, is in **[docs/workflow.md](docs/workflow.md)**:

1. Get ideas from content that's already working (Feed, or ideas from your agent).
2. Write a script based on them, yourself or with your AI agent.
3. Improve the script with comments and versions.
4. Record yourself, or generate the video.
5. Edit on your own computer; your agent uploads each version; you comment on moments and it makes the next one.
6. Package and post by hand, then watch how it does in Growth.

## Development

```bash
npm install
npm run dev                         # http://localhost:3000
npm run check                       # typecheck, lint and unit tests
npm run build
```

Node 22.13 or newer (the database uses Node's built-in `node:sqlite`). Settings → Updates says when a new version is out; installs started with `npm start` update with one button, Docker ones with `git pull && docker compose up -d --build`. To try the app without keys, start it once, then load made-up demo data into a fresh data folder:

```bash
DATA_DIR=./demo-data npm run dev     # create a password, then stop it
DATA_DIR=./demo-data npm run seed:demo
```

How the code is organized, and the rules for changing it (for people and AI assistants): [AGENTS.md](AGENTS.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Built with

Next.js 16, React 19, Tailwind CSS 4 and shadcn/ui, SQLite through `node:sqlite`, and the Model Context Protocol. Data: TikHub. AI: any agent over MCP.

## License

[MIT](LICENSE)
