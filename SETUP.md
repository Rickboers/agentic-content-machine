# Setup runbook

This file is written so an AI agent can set the Content Machine up for its owner from start to finish: Claude Code, Codex or another agent in a terminal, Claude in Chrome or a ChatGPT agent in a browser, or an agent already connected to the app over MCP. A person can follow it too.

## Rules for the agent

- **Ask the owner before** creating accounts, entering payment details, or spending money. Sign-ups and payments are theirs to do; you can open the pages and fill in the rest.
- **Never show a key or secret in the chat, a log or a commit.** Put keys only in `.env` (never committed), in the app's Settings, or through the MCP tools `save_data_key` and `configure_storage`, which can't read them back.
- **Verify every step** with the check listed under it. `npm run doctor` (terminal) and the MCP tool `get_setup_status` check everything for real and say what to fix.
- Don't open the app to the internet. Keep it on `localhost` or a private network (step 5).
- Nothing in this app posts to social media. Don't try to make it.
- **One app, no test copies.** Install it once, in the folder the owner picked, and test in that real app. Don't start a second "throwaway" copy with its own data or password; test things you add (a sample idea, a sample upload) can be archived or deleted afterwards.

## What the owner ends up with

| | Needed? | Cost |
| --- | --- | --- |
| The app (Docker or Node) | Yes | Free |
| TikHub key (Feed and Growth) | Optional; only for Feed and Growth | Pay as you go, about $1 to $4 a month for typical use |
| Cloudflare R2 bucket (edit files) | Optional; only on a server with little disk. On their own computer, skip it | Free tier, then a few cents per GB a month; no download fees |
| Tailscale (phone access, push) | Recommended | Free for personal use |

## 1. Choose where it runs

Ask the owner:

- **Their own computer** (simplest; an agent editing on the same computer reaches it at `http://localhost:3000`). Background checks run only while the computer is awake.
- **A small always-on server** (Hetzner, any VPS, a home server). Checks never miss; reach it through Tailscale.

## 2. Install and start

Needs either Docker (Docker Desktop on Mac or Windows) with Compose 2.24+, or Node 22.13+.

```bash
git clone https://github.com/Rickboers/agentic-content-machine.git
cd agentic-content-machine
cp .env.example .env
```

With Docker:

```bash
docker compose up -d --build
```

Without Docker:

```bash
npm install
npm run build
npm start        # keep this running; see docs/private-access.md to start it at login
```

If anyone other than the owner could reach the app before they choose a password (a server, a shared network), first set `SETUP_CODE=<random words>` in `.env`, tell the owner the code, and restart.

**Check:** `curl -s http://localhost:3000/api/health` returns `{"ok":true}`.

## 3. Password, or none

- **On the owner's own computer:** ask whether they want a password. Usually not: press **Skip, no password** on the first screen (or let them), and the app opens straight to Home from then on. A password can be added later in Settings → Security.
- **On a server or anything others can reach:** the owner opens the app and chooses the password themselves. Don't choose it for them; wait for them, and carry on in that same app once they're in.

Then **Home → Get set up** mirrors the rest of this runbook.

**Connect yourself over MCP** so you can do the rest with the tools named below:

- In a terminal in the app's folder: `npm run connect -- --claude` (Claude Code), `--cursor` (Cursor), `--folder <dir>`, or no flag to print the address, a token and configs for any client. With Docker: `docker compose exec app node scripts/connect.mjs` and run the command it prints on the host.
- With no password on the owner's computer, no token is needed: connect to `http://localhost:3000/api/mcp` (this repo's `.mcp.json` already does, as `content-machine-local`).
- Otherwise the owner can press Home → Get set up → Connect your AI agent.

**Check:** the `get_setup_status` tool answers.

## 4. TikHub (optional: for Feed and Growth)

If the owner already has another social data API, use it instead: follow [docs/providers.md](docs/providers.md) to add it, then save its key the same way.


1. Open <https://tikhub.io>. The owner signs up and adds a little credit (a few dollars is plenty to start).
2. In the TikHub dashboard, create an API key.
3. Save it, one of three ways:
   - MCP: `save_data_key { key }`
   - In the app: Settings → Data source → TikHub → Add
   - On the server: `TIKHUB_API_KEY=` in `.env`, then restart (`docker compose up -d`)

**Check:** `get_setup_status` (or Settings → Connections → Check, or `npm run doctor`) shows "TikHub: key works, balance $…".

## 5. Private access (recommended)

For the phone, push notifications and a server: Tailscale.

1. The owner installs Tailscale on the server or computer and on their phone, and signs in to the same account.
2. In the Tailscale admin (DNS page), turn on MagicDNS and HTTPS certificates.
3. On the machine running the app: `tailscale serve --bg 3000` (or the sidecar in `docker-compose.tailscale.yml`).
4. Set `APP_URL=https://<machine>.<tailnet>.ts.net` in `.env` and restart, so links in notifications and agent replies work.

**Check:** the `https://…ts.net` address opens the app on the phone.

Other options (SSH tunnel, Cloudflare Tunnel with Access, WireGuard): [docs/private-access.md](docs/private-access.md).

## 6. Cloudflare R2 for edit files (optional)

Skip this when the app runs on the owner's own computer: edit versions are then saved on its disk, play in the editor, and agents upload to it the same way. A bucket is worth it on a server with little disk, since each edit version is a large video file.

1. The owner signs in at <https://dash.cloudflare.com> (a free account works; R2 asks for a payment method even on the free tier).
2. **R2 Object Storage → Create bucket.** Name it, for example, `content-machine`. Leave it private (no public access).
3. **R2 → Manage API tokens → Create API token** (Account API token). Permission: **Object Read & Write**, applied to that one bucket. Create it.
4. Note the **Access Key ID**, the **Secret Access Key** (shown once) and the S3 endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (the account ID is on the R2 overview page).
5. Save them, one of three ways:
   - MCP: `configure_storage { endpoint, bucket, access_key_id, secret_access_key }`
   - In the app: Settings → Storage → Set up R2 (tests before saving)
   - On the server: `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` in `.env`, then restart

No CORS rules are needed: browsers upload through the app, and agents upload with signed links.

**Check:** `get_setup_status` shows "Storage: bucket … works (read, write, delete)".

Any S3-compatible storage works the same way (Backblaze B2, AWS S3, MinIO).

## 7. Make it theirs

Over MCP, or in the app:

- **Goal:** ask what's realistic, then `update_settings { shorts_per_day, long_per_week, timezone, creator_name, niche }`.
- **Their accounts:** `set_own_account { platform, profile }` for each platform they post on.
- **Creators to learn from:** ask for 5 to 20 in their niche, then `follow_creator { profile_url }` for each.
- **Notifications:** the owner turns them on in Settings → Notifications on each device. On iPhone, first Share → Add to Home Screen, then open it from there.

**Check:** `get_setup_status` shows every step done, and Feed shows posts within a minute or two.

## 8. AI: the owner's own agent (optional)

There's no AI key to set up. AI comes from the agent the owner already uses (Claude Code, Claude Desktop, ChatGPT, Cursor, Codex…), connected over MCP: see [docs/agents.md](docs/agents.md). For work while the owner is away (ideas every morning), see [docs/always-on-agent.md](docs/always-on-agent.md): a scheduled task in their agent app, or a 24/7 Claude Code agent on the server using a `claude setup-token` token. Both are optional.

## 9. Set up the editing folder

If the owner edits with an agent on their computer, use Home → Get set up → **Set up your editing folder**: it gives a command that writes `AGENTS.md` and a `.mcp.json` (the app's address and a token for that folder) into their editing folder, so the agent there is connected from the start. With the MCP connection you already have, you can't make tokens (owner only), so ask the owner to press it, or to run the command it shows. Then "do the comments on v2 of 'X'" works end to end: edit locally, upload the render as the next version, reply with the review link.

## Done when

- [ ] `/api/health` answers, and the owner can sign in from their phone.
- [ ] (If using TikHub) it works with a balance; Feed shows posts.
- [ ] (If using TikHub) their own accounts show followers in Growth.
- [ ] The goal bar shows their goal.
- [ ] A test upload on a video's Edit tab plays back (on disk, or in R2 if set up).
- [ ] (Recommended) Notifications are on for their phone.
- [ ] Their agent is connected over MCP, if they use one.

Then point the owner to [docs/workflow.md](docs/workflow.md).
