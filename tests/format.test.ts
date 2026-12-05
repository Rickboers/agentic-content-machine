import assert from "node:assert/strict";
import { test } from "node:test";
import { compact, engagementOf, scriptStats } from "../lib/format.ts";

test("engagement is interactions per view, unknown when the source gives no likes or comments", () => {
  assert.equal(engagementOf({ views: 1000, likes: 40, comments: 5, shares: 3, saves: 2 }), 0.05);
  assert.equal(engagementOf({ views: 1000, likes: null, comments: null, shares: null, saves: null }), null);
  assert.equal(engagementOf({ views: 0, likes: 1, comments: 1, shares: 0, saves: 0 }), null);
});

test("big numbers read short", () => {
  assert.equal(compact(950), "950");
  assert.equal(compact(1500), "1.5K");
  assert.equal(compact(2_000_000), "2M");
  assert.equal(compact(null), "–");
});

test("script stats count spoken words and find the hook", () => {
  const s = scriptStats("Stop scrolling. This saves you an hour.\n\nHere's how.");
  assert.equal(s.words, 9);
  assert.equal(s.hook, "Stop scrolling.");
});
