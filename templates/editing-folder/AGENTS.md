# Editing folder

Instructions for an AI agent editing videos on this computer. The content machine makes this file (with `.mcp.json`) for you under Home → Get set up → Set up your editing folder; adjust it to taste.

## Layout

- `raw/` original footage. Never change or delete these files.
- `assets/` music, logos, B-roll, fonts.
- `work/` temporary files. Safe to clear.
- `renders/` finished cuts, named `<video-name>-v<N>.mp4`.

## Rules

- Never overwrite an original or a previous render; make a new file.
- Check the result before you upload: play length, audio present, nothing cut mid-word.
- Keep it simple. Ask before big creative choices the comments don't cover.
- Never post or schedule anything on social media.

## ffmpeg basics

```bash
# Inspect a file
ffprobe -v error -show_entries format=duration:stream=width,height,codec_name -of compact raw/clip.mov

# Cut (re-encode for exact cuts)
ffmpeg -ss 00:00:03.2 -to 00:00:41.0 -i raw/clip.mov -c:v libx264 -crf 18 -c:a aac work/cut.mp4

# Join clips that share settings (list.txt has lines like: file 'work/a.mp4')
ffmpeg -f concat -safe 0 -i list.txt -c copy work/joined.mp4

# Vertical 1080x1920 for Shorts, Reels and TikTok
ffmpeg -i work/joined.mp4 -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -c:a copy work/vertical.mp4

# Even loudness (about -14 LUFS for social)
ffmpeg -i work/vertical.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:v copy work/loud.mp4

# Burn in captions from an .srt
ffmpeg -i work/loud.mp4 -vf "subtitles=work/captions.srt" -c:a copy work/captioned.mp4

# Final export: H.264 + AAC, plays everywhere
ffmpeg -i work/captioned.mp4 -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart renders/my-video-v1.mp4
```

## Content Machine

This folder is already connected to the content machine: `.mcp.json` next to this file holds its address and a token (Claude Code reads it and asks once to allow the `content-machine` server; other agents can use the same address and token). Keep `.mcp.json` private and out of git.

Start working right away: use its tools (`get_video`, `start_upload`…). Find the video by its title with `list_videos` if you weren't given its id. Check the connection with `get_overview` if unsure.

**Before editing:** `get_video` for the script, notes and every comment. Comments on an edit version have `editVersion` and `atSeconds`: handle each one.

**After each render, upload it as the next version:**

1. `start_upload` with the video id and the file name. It returns a URL and a ready `curl` command.
2. Run the curl command to PUT the file (pass `local_path` with the file's full path, so it works from any folder). Any size works.
3. `finish_upload` with the upload id, a short `note` of what changed, and the length, width and height (from ffprobe).
4. For every comment you handled, `resolve_comment` with a one-line reply.
5. Reply in the chat with the `reviewLink` from step 3, so the owner can watch it right away.

If the content machine tools aren't available, say so (the owner can make a new folder setup in the app: Home → Get set up → Set up your editing folder) and stop after rendering; don't upload anywhere else.
