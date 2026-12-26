import assert from "node:assert/strict";
import { test } from "node:test";
import { allowAttempt, fileName, isAppPath, isWebUrl, safeKey } from "../lib/server/guards.ts";

test("safeKey accepts app-made keys", () => {
  assert.equal(safeKey("videos/abc/edit-1234-a.mp4"), "videos/abc/edit-1234-a.mp4");
});

test("safeKey rejects paths that climb out, absolute paths and spaces", () => {
  for (const key of ["../x", "/etc/passwd", "a/../b", "a b.mp4", "", "a\\b"]) {
    assert.throws(() => safeKey(key), /Bad file key/, key);
  }
});

test("fileName makes a safe short name", () => {
  assert.equal(fileName("My Video (final).mp4"), "My-Video-final-.mp4");
  assert.equal(fileName("///"), "file");
  assert.ok(fileName("a".repeat(200)).length <= 80);
});

test("isAppPath accepts pages in this app only", () => {
  assert.equal(isAppPath("/videos/abc"), true);
  for (const p of ["//evil.com", "/\\evil.com", "https://x", "videos/abc", "/a b"]) {
    assert.equal(isAppPath(p), false, p);
  }
});

test("isWebUrl accepts web links only", () => {
  assert.equal(isWebUrl("https://example.com/a?b=1"), true);
  assert.equal(isWebUrl("http://example.com"), true);
  for (const u of ["javascript:alert(1)", "data:text/html,x", "https://exa mple.com", "ftp://x.com"]) {
    assert.equal(isWebUrl(u), false, u);
  }
});

const MIN = 60 * 1000;

test("allowAttempt allows 10 tries from one address, then refuses", () => {
  const t = 1_000_000_000_000;
  for (let i = 0; i < 10; i++) assert.equal(allowAttempt("10.0.0.1", t + i), true, `try ${i + 1}`);
  assert.equal(allowAttempt("10.0.0.1", t + 11), false);
  // another address is still fine
  assert.equal(allowAttempt("10.0.0.2", t + 12), true);
});

test("allowAttempt refuses everything after 50 tries in all", () => {
  const t = 2_000_000_000_000; // well past the window of the previous test
  for (let i = 0; i < 50; i++) assert.equal(allowAttempt(`192.168.0.${i}`, t + i), true, `try ${i + 1}`);
  assert.equal(allowAttempt("192.168.1.1", t + 60), false);
  // after 15 minutes it opens again
  assert.equal(allowAttempt("192.168.1.1", t + 16 * MIN), true);
});
