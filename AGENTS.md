# Agentic Content Machine: notes for contributors and AI assistants

A self-hosted, single-owner app for making videos: ideas, scripts, edits, posting goals, growth, and an MCP server for agents. It is meant to be **simple for non-power users**: fewer, clearer features beat more options. Read [README.md](README.md) for the product and [docs/workflow.md](docs/workflow.md) for how it's used.

## Commands

```bash
npm run dev          # http://localhost:3000, data in ./data
npm run check        # typecheck + lint + unit tests (tests/); run before every commit
npm run build        # production build (standalone output, used by Docker)
npm start            # run the build without Docker (scripts/start.mjs)
DATA_DIR=./demo-data npm run seed:demo   # made-up demo data in a fresh folder
```

## Map

| Path | What |
| --- | --- |
| `app/(app)/` | Signed-in pages: Home, Videos, a video, Feed, Growth, Settings. Static shells (the UI is in `components/`); `proxy.ts` sends visitors without a session to sign in. |
| `app/login/` | Sign-in, and choosing the password on first run. |
| `app/api/` | JSON routes. Every route is wrapped in `api()` from `lib/server/api.ts` (auth, errors, JSON). |
| `app/api/mcp/route.ts` | The MCP server (Streamable HTTP, JSON responses). Its tools are in `lib/server/tools.ts`. |
| `lib/server/db.ts` | SQLite through `node:sqlite`, and the migrations. |
| `lib/server/videos.ts` | Videos, stages, script versions, comments, edit versions, uploads, the pipeline numbers. |
| `lib/server/feed.ts`, `growth.ts` | Followed creators and your own accounts; "against their usual". |
| `lib/server/providers/` | Social data providers behind one contract (`types.ts`); TikHub is the built-in one, `_template.ts` starts another (guide: `docs/providers.md`). Parse defensively; unknown stays `null`. |
| `lib/server/posting.ts` | The posting goal, streak and week. |
| `lib/server/jobs.ts` | Background work, ticking every minute in the server process. |
| `lib/server/notify.ts` | Bell and web push. |
| `lib/server/storage.ts` | Media on disk or in an S3-compatible bucket (from `.env` or saved in Settings). |
| `lib/server/checks.ts`, `scripts/doctor.mjs` | Live setup checks, for Settings, the `get_setup_status` tool and the terminal. Keep them in step. |
| `SETUP.md`, `llms.txt` | The setup runbook agents follow, and the index for AI readers. Update them when setup changes. |
| `scripts/connect.mjs`, `.mcp.json` | `npm run connect` makes a token and adds the MCP server to an agent; the repo's `.mcp.json` connects agents working here to a local app with no password. |
| `lib/types.ts`, `lib/time.ts`, `lib/format.ts` | Shared types, time-zone days, display helpers. |
| `components/ui/` | shadcn/ui components, restyled to look like Apple's system apps. |
| `templates/editing-folder/AGENTS.md` | Starter instructions for an agent editing on the owner's computer. |

## Rules

- **Simple first.** Before adding a feature, ask whether a non-power user needs it. Prefer a sensible default over a setting.
- **Never post to social media.** Posting and scheduling are by hand on purpose.
- **One owner.** No sign-ups or teams. Agents use the bearer token from Settings; owner-only actions (password, agent token, backups, deleting videos) call `ownerOnly(who)`. Agents may save provider keys and storage settings, write-only.
- **Database:** add a new entry to `MIGRATIONS` in `lib/server/db.ts` for schema changes; never edit one that has shipped.
- **Agent tools:** a new capability that an agent should have goes in `lib/server/tools.ts` with a clear description, and in the table in `docs/agents.md`. Script and edit changes by agents must stay versioned.
- **Measured numbers only.** What a source doesn't give stays `null` and shows as a dash; never estimate silently.
- **Secrets:** never commit keys, tokens, personal data or real account names. Use `.env` (ignored) and made-up examples.
- **Design:** Apple-like and calm. Use the tokens in `app/globals.css` (one blue accent, system font, grouped lists, `panel`, `group-list`), sentence case, no uppercase labels, an icon and a word on main buttons, 44px touch targets, no horizontal scroll at 375px, light and dark both checked.
- **Releases:** bump `version` in `package.json` and add a line to `CHANGELOG.md`; installs compare it with `main` to offer updates (Settings → Updates).
- **Client code** reads data with `useApi` and changes it with `request`/`act` from `lib/client.ts`.
- **Speed:** pages and layouts stay static: never read the database, cookies or `searchParams` in them (that makes every navigation wait on the server); read query values with `useQueryParam` and update the address with `history.replaceState`. Data comes from the API through `useApi`, which keeps answers on the device; anything you type into (a script, captions) must never be seeded from a saved copy. Show changes optimistically, then confirm.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
