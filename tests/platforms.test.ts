import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProfile } from "../lib/platforms.ts";

test("profile links are recognised", () => {
  assert.deepEqual(parseProfile("https://www.instagram.com/some.creator/"), { platform: "instagram", handle: "some.creator", url: "https://www.instagram.com/some.creator/" });
  assert.equal(parseProfile("tiktok.com/@Some_Creator")?.handle, "some_creator");
  assert.equal(parseProfile("https://x.com/someone/status/123")?.platform, "x");
  assert.equal(parseProfile("https://twitter.com/someone")?.handle, "someone");
  assert.equal(parseProfile("https://www.youtube.com/@SomeChannel/videos")?.handle, "@SomeChannel");
  assert.equal(parseProfile("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv")?.handle, "UCabcdefghijklmnopqrstuv");
});

test("a bare handle needs a platform", () => {
  assert.equal(parseProfile("@someone"), null);
  assert.equal(parseProfile("@someone", "tiktok")?.url, "https://www.tiktok.com/@someone");
  assert.equal(parseProfile("channel", "youtube")?.handle, "@channel");
});

test("other links are refused", () => {
  assert.equal(parseProfile("https://example.com/someone"), null);
  assert.equal(parseProfile(""), null);
});
