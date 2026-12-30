/** Per-screen gate: a stale read must never replace a completed attendance write. */
export function createAttendanceRefreshGate() {
  let version = 0, writing = false, activeRead: number | null = null;
  return {
    startRead() { return writing ? null : ++version; },
    // Concurrent focus/visibility events represent the same screen refresh.
    // A write invalidates its old read, so a fresh post-write read may proceed.
    startCoalescedRead() {
      if (writing || activeRead === version) return null;
      activeRead = ++version;
      return activeRead;
    },
    finishRead(read: number) { if (activeRead === read) activeRead = null; },
    canApplyRead(read: number) { return !writing && read === version; },
    beginWrite() { if (writing) return false; writing = true; ++version; return true; },
    finishWrite() { writing = false; },
  };
}

/** The daily and leadership attendance screens have all needed data in their
 * presence payload; only academic actions require full teaching assignments. */
export function needsTeachingAssignments(tab: string, pilotEnabled: boolean) {
  return pilotEnabled && (tab === "lessons" || tab === "exams" || tab === "hqls");
}

/** Batch events emitted by several panels after one action; don't defer later
 * bursts indefinitely. The caller owns the timer and may still refresh manually. */
export function createActivityBurstRefresh(schedule: (callback: () => void, delay: number) => number, cancel: (timer: number) => void, refresh: () => void) {
  let timer: number | undefined;
  return {
    request() {
      if (timer !== undefined) return;
      timer = schedule(() => {timer = undefined; refresh();}, 400);
    },
    dispose() {
      if (timer !== undefined) cancel(timer);
      timer = undefined;
    },
  };
}
