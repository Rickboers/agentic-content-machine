# The workflow, from idea to posted

This is how one video moves through the machine. You can do every step yourself in the app, or hand any of them to an AI agent connected over MCP ([agents.md](agents.md)). The app keeps the versions and comments either way, so nothing an agent does is lost or final.

```
Feed ──► Idea ──► Script ──► Film ──► Edit ──► Post ──► Growth
          ▲        │ comments  │        │ versions   │ by hand   │
          │        │ versions  │        │ comments   │           │
          └──────── what worked feeds the next ideas ◄───────────┘
```

## 0. Set up once

On **Home**, follow **Get set up**: your posting goal, your TikHub key, your own accounts, the creators you learn from, notifications on your phone, and (optionally) your AI agent. Each step opens right there. You can change everything later in **Settings**.

Be realistic with the goal. One short a day you actually hit beats three you miss. The bar at the top of every screen keeps score.

## 1. Get ideas from content that's already working

Open **Feed**. It shows the newest posts from the creators you follow, and how each one did **against that creator's usual** (allowing for how old the post is). A post at 3× usual or more gets a flame: that topic or format clearly landed.

- Sort by **Beating their usual** to see the outliers, or **Most engaging** for what people interact with most.
- **Taking off this week** at the top is the short list.
- Tap **+ Idea** on a post to put it in your Ideas column, with the original linked as its source.

Or let your agent find them: *"Look at what's beating its usual in my Feed this week and my own best posts, and add three video ideas with a hook and why each should work now."* Ideas an agent adds get a sparkle on their card. To get them every morning, schedule that prompt: see [always-on-agent.md](always-on-agent.md) (a scheduled task in your agent app, or a 24/7 agent on your server).

Don't copy a post. Ask what it proves (a hook, a format, a topic people want) and make it yours.

## 2. Write the script

Move the idea to **Script** with the arrow on its card (or **Script →** on the video). Then write it on the **Script** tab, or:

- ask your agent: *"Write the script for the video 'X' in my content machine. Look at its source post and notes."*

Short paragraphs read best when you're recording from a phone. Put shots and demos on their own line in square brackets, like `[Screen recording: settings page]`.

## 3. Improve it with comments and versions

Select any words in the script and comment on them ("weaker than the hook in the source", "too long"), or leave a general comment. Then:

- fix it yourself, or
- ask your agent: *"Work through the open comments on 'X'."*

Every agent rewrite is saved as a numbered **version** first, and each comment gets a one-line reply and is resolved. Tap **Save version** before your own big rewrites. Open the version list to read or **Restore** any earlier one.

Go round as many times as it takes. When it reads well out loud, move it to **Film**.

## 4. Record, or generate

Record however you like: a phone and a window is enough for talking-head shorts. Keep the script open on the **Script** tab while you film.

You can also generate the video instead of filming it: an AI avatar or voice tool, or a coded motion-graphics video your agent builds. The machine doesn't care where the footage comes from, only that the edit lands in step 5.

## 5. Edit on your computer, review in the machine

Editing happens **on your own computer**, in whatever you use: a timeline editor, or an AI agent working with ffmpeg in a folder. The machine never processes video; it's where you review.

The loop:

1. Render a cut and upload it on the video's **Edit** tab (drag the file in), or let your agent upload it. Each upload becomes **v1, v2, v3…**
2. Watch it. Pause where something's off and comment: the comment is pinned to that moment (dots on the timeline jump back to it).
3. The next version handles the comments, and you compare.

With an agent, set up your editing folder with [templates/editing-folder/AGENTS.md](../templates/editing-folder/AGENTS.md). Then you can say *"Make the edit for 'X' from raw/clip1.mov"* or *"Do the comments on v2"*: the agent edits locally, uploads the render as the next version, and replies in your chat with the review link. You get a notification on your phone when it's ready.

Old versions clean themselves up: each video keeps its newest three, and older ones go after a week (unless you chose one for the post).

## 6. Package and post, by hand

On the **Post** tab:

- write the caption for each platform (Instagram, TikTok, YouTube Shorts for a short; title, description and tags for a long video), each with its own copy button,
- add the thumbnail or cover,
- pick which edit version is the post (**Use for the post**) and save it to your phone or computer.

Not posting it yet? **Ready to post** keeps it in reserve without counting it as stuck. When it's live, post it yourself on each platform and tap **Mark posted** (per platform, with the link if you like). The goal bar updates straight away.

The machine doesn't post or schedule anything for you. That's on purpose for now: posting stays in your hands. Agentic posting and scheduling could be added later.

## 7. Watch how it does, and stay on track

**Growth** checks your accounts once a day. Posts it finds also count toward your goal, so you don't have to mark everything by hand. Stand-outs (twice your usual or more) are marked, and engagement rate (likes, comments, shares and saves per view) is the number to watch.

Your check-in times (Settings → Notifications) nudge you only when you're behind. A video that sits in one stage for a week gets flagged, and the board shows where work is piling up (the **bottleneck**).

What works goes back into step 1.
