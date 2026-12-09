import assert from "node:assert/strict";
import test from "node:test";
import { eventMatchesDateRange, formatEventDates } from "./eventDates.js";

const inTimezone = (timezone, run) => {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
};

test("keeps civil date labels while formatting real timestamps in Argentina", () => {
  inTimezone("America/Argentina/Buenos_Aires", () => {
    assert.equal(formatEventDates({ startsAt: "2026-12-12T00:00:00.000Z", datePrecision: "civil" }), "12 dic 2026");
    assert.equal(
      formatEventDates({ startsAt: "2026-12-13T00:30:00.000Z", datePrecision: "instant" }),
      "12 dic 2026, 9:30 p. m.",
    );
  });
});

test("keeps a civil event visible through 23:59 ART and hides it at midnight", () => {
  inTimezone("America/Argentina/Buenos_Aires", () => {
    const event = { startsAt: "2026-12-12T00:00:00.000Z", datePrecision: "civil" };
    assert.equal(eventMatchesDateRange(event, "week", new Date("2026-12-12T23:59:00-03:00")), true);
    assert.equal(eventMatchesDateRange(event, "week", new Date("2026-12-13T00:00:00-03:00")), false);
  });
});

test("an explicit instant at UTC midnight remains the prior Argentina day", () => {
  inTimezone("America/Argentina/Buenos_Aires", () => {
    assert.equal(
      formatEventDates({ startsAt: "2026-12-13T00:00:00.000Z", datePrecision: "instant" }),
      "12 dic 2026, 9:00 p. m.",
    );
  });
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
