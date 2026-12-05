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
| **Agents** | A built-in MCP server and REST API, plus optional built-in AI (three ideas every morning, script drafts that work through your comments). |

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

- **Claude Code, Codex or any terminal agent:** "Clone https://github.com/<owner>/agentic-content-machine and follow its SETUP.md to set it up on this computer. Ask me before you create accounts or pay for anything, and never show my keys in the chat."
- **Claude in Chrome, a ChatGPT agent, or any browser agent:** "Open https://github.com/<owner>/agentic-content-machine/blob/main/SETUP.md and do the browser parts with me: the TikHub key and the Cloudflare R2 bucket. Then paste them into my Content Machine at http://localhost:3000 under Settings → Data sources and Settings → Storage."
- **An agent already connected over MCP:** "Run get_setup_status on my content machine and finish the setup with me."

## Quick start (Docker)

You need Docker with Compose v2.24 or newer.

```bash
git clone https://github.com/<owner>/agentic-content-machine.git
cd agentic-content-machine
cp .env.example .env        # optional: add keys now, or later in Settings
docker compose up -d
```

Open <http://localhost:3000>, choose your password, and follow **Get set up** on Home. Everything is stored in `./data` (one SQLite database plus your media files).

The app only listens on `127.0.0.1`. To use it from your phone, reach it privately (next section). Don't open the port to the internet.

## Where to run it

It runs anywhere Docker or Node runs. Pick by how you work:

- **Your own computer (simplest).** Everything stays on your machine, and an AI agent editing videos on that same computer talks to it at `http://localhost:3000`. Background checks and notifications only run while the computer is awake and the app is running.
- **A small server (Hetzner, any VPS, a home server).** Always on, so daily checks and check-ins never miss, and you reach it from your phone and laptop through Tailscale. Around 1 GB of memory is plenty.

**On your own computer without Docker** (Node 22.13 or newer):

```bash
git clone https://github.com/<owner>/agentic-content-machine.git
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

Nothing is required to start: the board, scripts, edits, comments, packaging and goals all work with no keys. Keys unlock the parts that read the outside world.

**The one key most people need is TikHub.** It reads Feed and Growth for all four platforms. The rest are optional extras.

| Key | Needed? | What it adds | Cost | Where |
| --- | --- | --- | --- | --- |
| `TIKHUB_API_KEY` | **Yes, for Feed and Growth** | Public posts, numbers and followers on Instagram, TikTok, YouTube and X. No logins to your accounts. | Pay as you go, about $0.001 per check; following 20 creators, checked twice a day, is roughly $1 to $4 a month | [tikhub.io](https://tikhub.io) |
| `YOUTUBE_API_KEY` | Optional | Better YouTube numbers for free: exact dates for Shorts (TikHub can't date them) plus likes and comments. When set, YouTube uses it instead of TikHub. | Free | [Google Cloud console](https://console.cloud.google.com/apis/library/youtube.googleapis.com): enable YouTube Data API v3, create an API key |
| `ANTHROPIC_API_KEY` | Optional | Built-in AI only: three ideas every morning and the "Draft with AI" button. Skip it if you use your own agent (Claude Code, ChatGPT, Cursor…) over MCP, or no AI. | Pay per use, a few cents a day | [console.anthropic.com](https://console.anthropic.com) |
| `S3_*` (four values) | Recommended for editing | Keep edit versions and pictures in a Cloudflare R2 bucket (or B2, S3, MinIO) instead of on disk; agents upload renders straight to it. Can also be set in Settings → Storage. | R2: free tier, no download fees | [Cloudflare R2](https://dash.cloudflare.com) (steps in [SETUP.md](SETUP.md#6-cloudflare-r2-for-edit-files-recommended-for-editing)) |
| `TS_AUTHKEY` | Only for the Tailscale sidecar | | Free for personal use | [Tailscale admin](https://login.tailscale.com/admin/settings/keys) |

Keys and the bucket can go in `.env` or be saved in **Settings** (or by your agent over MCP); a value in `.env` always wins. Check them all with **Settings → Connections** or `npm run doctor`. Your own AI agents don't need any of these: they connect with an agent token you make in **Settings → Agents**. Push notification keys are generated on first start. See [.env.example](.env.example) for every option.

## Connect your AI agent

Make a token in **Settings → Agents**, then add the server to your client. For Claude Code:

```bash
claude mcp add --transport http content-machine https://<your-address>/api/mcp \
  --header "Authorization: Bearer <token>"
```

Configs for Cursor, Codex, VS Code, Gemini CLI and Claude Desktop, the full tool list and the REST API: [docs/agents.md](docs/agents.md).

To have an agent edit on your computer and upload each render for review, drop [templates/editing-folder/AGENTS.md](templates/editing-folder/AGENTS.md) into your editing folder.

## How to use it

The whole loop, from an idea you spotted to a posted video, is in **[docs/workflow.md](docs/workflow.md)**:

1. Get ideas from content that's already working (Feed, or three AI ideas a day).
2. Write a script based on them, yourself or with AI.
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

Node 22.13 or newer (the database uses Node's built-in `node:sqlite`). To try the app without keys, start it once, then load made-up demo data into a fresh data folder:

```bash
DATA_DIR=./demo-data npm run dev     # create a password, then stop it
DATA_DIR=./demo-data npm run seed:demo
```

How the code is organized, and the rules for changing it (for people and AI assistants): [AGENTS.md](AGENTS.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## Built with

Next.js 16, React 19, Tailwind CSS 4 and shadcn/ui, SQLite through `node:sqlite`, and the Model Context Protocol. Data sources: TikHub and the YouTube Data API. AI: the Anthropic API.

## License

[MIT](LICENSE)
