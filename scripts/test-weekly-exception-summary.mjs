import assert from "node:assert/strict";
import { summariseWeeklyExceptions } from "../src/lib/khpos/ops/weekly-exception-summary.ts";

const startInclusive = "2026-12-13T23:00:00Z", endExclusive = "2026-12-20T23:00:00Z";
const open = "2026-12-15T10:00:00Z", before = "2026-12-12T10:00:00Z", later = "2026-12-19T10:00:00Z";
const make = (id, events = [], overrides = {}) =>
  ({ id, campusId: "campus-a", openedAt: open, sensitivity: "ordinary", events, ...overrides });
const histories = [
  make("campus", [{ kind: "route", tier: "campus", at: open }, { kind: "resolved", at: later }]),
  make("escalated", [
    { kind: "route", tier: "hq", at: open }, { kind: "route", tier: "vision", at: later },
    { kind: "route", tier: "hq", at: later }, { kind: "resolved", at: endExclusive },
  ]),
  make("head-office", [{ kind: "route", tier: "hq", at: open }, { kind: "resolved", at: later }]),
  make("unknown"),
  make("carry", [], { openedAt: before }),
  make("inactive-closed", [{ kind: "resolved", at: before }], { openedAt: before }),
  make("exclude-restricted", [], { sensitivity: "restricted" }),
  make("exclude-unknown-sensitivity", [], { sensitivity: "unknown" }),
  make("exclude-other-campus", [], { campusId: "campus-b" }),
  make("exclude-future", [], { openedAt: endExclusive }),
];
const input = { startInclusive, endExclusive, campusId: "campus-a", coverage: "complete", histories };
assert.deepEqual(summariseWeeklyExceptions(input).counts,
  { campusResolved: 1, hqRequired: 1, visionRequired: 1, unclassified: 1, stillOpen: 2, carriedOpen: 1 });
assert.equal(summariseWeeklyExceptions({ ...input, coverage: "unverified" }).counts, null);
assert.equal(summariseWeeklyExceptions({ ...input, coverage: "partial" }).availability, "partial");
assert.equal(summariseWeeklyExceptions({ ...input, coverage: "partial" }).counts, null);
assert.equal(summariseWeeklyExceptions({ ...input, coverage: "unverified" }).availability, "unverified");
assert.throws(() => summariseWeeklyExceptions({ ...input, histories: [...histories, histories[0]] }), /Duplicate/);
assert.throws(() => summariseWeeklyExceptions({ ...input, endExclusive: startInclusive }), /seven-day/);
console.log("Passed: weekly windows, highest route, unresolved carryover, missing coverage and disclosure exclusions.");

