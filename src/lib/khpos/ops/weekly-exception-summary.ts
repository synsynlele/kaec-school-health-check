export type ExceptionRoute = "campus" | "hq" | "vision";
export type ExceptionEvent = {
  at: string;
} & (
  | { kind: "route"; tier: ExceptionRoute }
  | { kind: "resolved" | "reopened" }
);
export type ExceptionHistory = {
  id: string;
  campusId: string;
  openedAt: string;
  sensitivity: "ordinary" | "restricted" | "unknown";
  events: readonly ExceptionEvent[];
};
const rank: Record<ExceptionRoute, number> = { campus: 1, hq: 2, vision: 3 };

export function summariseWeeklyExceptions(input: {
  campusId: string;
  startInclusive: string;
  endExclusive: string;
  coverage: "complete" | "partial" | "unverified";
  histories: readonly ExceptionHistory[];
}) {
  const start = Date.parse(input.startInclusive), end = Date.parse(input.endExclusive);
  if (!Number.isFinite(start) || end - start !== 7 * 24 * 60 * 60 * 1000) throw new Error("Choose a complete seven-day reporting window.");
  const base = { startInclusive: input.startInclusive, endExclusive: input.endExclusive };
  if (input.coverage !== "complete") return { ...base, availability: input.coverage, counts: null };

  const counts = { campusResolved: 0, hqRequired: 0, visionRequired: 0, unclassified: 0, stillOpen: 0, carriedOpen: 0 };
  const seen = new Set<string>();
  for (const item of input.histories) {
    if (item.campusId !== input.campusId || item.sensitivity !== "ordinary") continue;
    if (seen.has(item.id)) throw new Error("Duplicate exception history.");
    seen.add(item.id);
    const opened = Date.parse(item.openedAt);
    if (!Number.isFinite(opened)) throw new Error("Missing exception creation time.");
    if (opened >= end) continue;
    const events = item.events.map((event) => ({ ...event, time: Date.parse(event.at) }));
    if (events.some((event) => !Number.isFinite(event.time) || event.time < opened)) throw new Error("Invalid exception event time.");
    events.sort((a, b) => a.time - b.time);
    let tier: ExceptionRoute | null = null;
    let resolved = false;
    let touched = opened >= start;
    for (const event of events) {
      if (event.time >= end) break;
      if (event.time >= start) touched = true;
      if (event.kind === "route") {
        if (tier === null || rank[event.tier] > rank[tier]) tier = event.tier;
      } else if (event.kind === "resolved") {
        resolved = true;
      } else {
        resolved = false;
      }
    }
    if (!touched) {
      if (!resolved) counts.carriedOpen += 1;
      continue;
    }
    if (tier === "vision") counts.visionRequired += 1;
    else if (tier === "hq") counts.hqRequired += 1;
    else if (tier === "campus" && resolved) counts.campusResolved += 1;
    else if (tier === null) counts.unclassified += 1;
    if (!resolved) counts.stillOpen += 1;
  }
  return { ...base, availability: "complete" as const, counts };
}

