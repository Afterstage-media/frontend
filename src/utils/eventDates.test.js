import assert from "node:assert/strict";
import test from "node:test";
import { eventMatchesDateRange, formatEventDates } from "./eventDates.js";

test("keeps civil date labels while formatting real timestamps in Argentina", () => {
  assert.match(formatEventDates({ startsAt: "2026-12-12T00:00:00.000Z" }), /12/);
  assert.match(formatEventDates({ startsAt: "2026-12-13T00:30:00.000Z" }), /12/);
});

test("week range includes today plus six civil days and excludes day eight", () => {
  const now = new Date("2026-12-09T15:00:00-03:00");
  assert.equal(eventMatchesDateRange({ startsAt: "2026-12-15T00:00:00.000Z" }, "week", now), true);
  assert.equal(eventMatchesDateRange({ startsAt: "2026-12-16T00:00:00.000Z" }, "week", now), false);
});

test("keeps multi-day ranges visible while they are active and expires them afterward", () => {
  const event = { startsAt: "2026-12-08T18:00:00.000Z", endsAt: "2026-12-10T02:00:00.000Z" };
  assert.equal(eventMatchesDateRange(event, "week", new Date("2026-12-09T15:00:00Z")), true);
  assert.equal(eventMatchesDateRange(event, "week", new Date("2026-12-10T03:00:00Z")), false);
});
