import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, calendarDay, mondayOf, postDay, postDayStart, zonedTime } from "../lib/time.ts";

test("a post at 1am counts for the day before when days start at 4am", () => {
  const t = Date.UTC(2026, 11, 5, 1, 0); // 01:00 UTC on 5 Dec
  assert.equal(calendarDay(t, "UTC"), "2026-12-05");
  assert.equal(postDay(t, "UTC", 4), "2026-12-04");
  assert.equal(postDay(t, "UTC", 0), "2026-12-05");
});

test("days follow the owner's time zone", () => {
  const t = Date.UTC(2026, 11, 5, 18, 0); // 18:00 UTC = 03:00 next day in Tokyo
  assert.equal(calendarDay(t, "Asia/Tokyo"), "2026-12-06");
  assert.equal(postDay(t, "Asia/Tokyo", 4), "2026-12-05");
});

test("weeks start on Monday", () => {
  assert.equal(mondayOf("2026-12-05"), "2026-11-30"); // a Saturday
  assert.equal(mondayOf("2026-11-30"), "2026-11-30");
  assert.equal(mondayOf("2026-12-06"), "2026-11-30"); // Sunday
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("local wall-clock times become the right moment, across daylight saving", () => {
  assert.equal(zonedTime("2026-07-01", 9, "Europe/Amsterdam"), Date.UTC(2026, 6, 1, 7));
  assert.equal(zonedTime("2026-12-01", 9, "Europe/Amsterdam"), Date.UTC(2026, 11, 1, 8));
  assert.equal(postDayStart("2026-12-05", "UTC", 4), Date.UTC(2026, 11, 5, 4));
});
