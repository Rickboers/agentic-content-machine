# Data providers

Feed and Growth read public posts, numbers and follower counts through one **data provider**. The app ships with [TikHub](https://tikhub.io), which covers Instagram, TikTok, YouTube and X with one key. If you already pay for another social data API, add it as a provider instead. It's one file, and an AI agent can write it for you.

## How it works

Everything outside `lib/server/providers/` talks to a provider through one small contract (`lib/server/providers/types.ts`):

| Function | Returns |
| --- | --- |
| `fetchPosts(account, key)` | The account's newest posts (about one page), each with its id, link, caption, picture, format, date, views, likes, comments, shares and saves |
| `fetchProfile(account, key)` | Followers, display name and profile picture |
| `check(key)` | Whether the key works, ideally without reading any posts |

Plus a few fields: `id`, `name`, `website`, `keyEnv` (the environment variable for its key), `platforms` (which of Instagram, TikTok, YouTube and X it can read) and `pricing` (shown in Settings).

The app handles the rest: when to check, saving posts, "against their usual", keeping expiring pictures, notifications and the agent tools.

## Add a provider

1. Copy `lib/server/providers/_template.ts` to `lib/server/providers/<name>.ts`.
2. Fill in `call`, `fetchPosts`, `fetchProfile` and `check` from the provider's API docs. Follow the rules at the top of the template:
   - public data only;
   - anything the API doesn't give is `null`, never a guess;
   - leave out reposts and replies;
   - `format` is `"short"` for Reels, TikToks and Shorts, `"long"` for regular YouTube videos, `"post"` for X;
   - `publishedAt` is milliseconds; `null` if unknown;
   - throw an `Error` with a plain message the owner can act on.
3. Add it to `PROVIDERS` in `lib/server/providers/index.ts`.
4. Run `npm run check` and `npm run build`.
5. Pick it in **Settings → Data source** (or set `DATA_PROVIDER=<id>` in `.env`), save its key there (or in its `keyEnv` variable), and press **Settings → Connections → Check**.
6. Follow one creator per platform and confirm Feed shows their posts with numbers, then add your own accounts and confirm Growth shows followers.

A provider that covers only some platforms is fine: list just those in `platforms`. Accounts on other platforms then show a clear error instead of failing silently.

## Prompt for an AI agent

> Read docs/providers.md and lib/server/providers/_template.ts in this repo, then add a data provider for <provider name> using its API docs at <link>. My key is in the environment as <KEY_NAME>; don't print it. Test it on one creator per platform with as few calls as possible, and tell me the cost per check.

If the provider would be useful to others, open a pull request with the new file.
