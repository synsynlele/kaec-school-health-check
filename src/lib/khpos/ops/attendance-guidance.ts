import type { KhposPresenceWorkspace, KhposPresencePeriod } from "@/lib/khpos/ops/presence";

export type AttendanceStepKind = "school_in" | "school_out" | "class_in" | "class_out";
export type AttendanceStepStatus = "done" | "due" | "upcoming" | "blocked" | "missed" | "ready";

export interface AttendanceStep {
  id: string;
  kind: AttendanceStepKind;
  title: string;
  instruction: string;
  actionLabel: string;
  status: AttendanceStepStatus;
  dueAt: string | null;
  recordedAt: string | null;
  periodId: string | null;
  classLabel: string | null;
  schedule: string | null;
  urgent: boolean;
  previousClass?: { id: string; label: string };
}

const LAGOS = "Africa/Lagos";
const HALF_HOUR = 30 * 60_000;

export function lagosLocalDay(nowMs: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LAGOS, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function schoolClockMs(localDay: string, clock: string): number {
  // Nigeria has a fixed UTC+01:00 offset; attendance timestamps are already
  // recorded in Africa/Lagos in the existing O74 database functions.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDay) || !/^\d{2}:\d{2}$/.test(clock)) return Number.NaN;
  return Date.parse(`${localDay}T${clock}:00+01:00`);
}

function isToday(localDay: string, weekday: number) {
  const utcDay = new Date(`${localDay}T12:00:00Z`).getUTCDay();
  return (utcDay === 0 ? 7 : utcDay) === weekday;
}

function stamp(nowMs: number, target: number): string {
  return Number.isFinite(target) ? new Date(target).toISOString() : new Date(nowMs).toISOString();
}

export function calendarPauseForDay(
  presence: KhposPresenceWorkspace,
  campusId: string | null,
  day: string,
  lessons: boolean,
) {
  return presence.calendarClosures?.find(entry =>
    (entry.campus_id === null || entry.campus_id === campusId) &&
    entry.start_day <= day && entry.end_day >= day &&
    (entry.kind === "closure" || lessons)
  ) ?? null;
}

export function calendarPauses(presence: KhposPresenceWorkspace, campusId: string | null, day: string, lessons: boolean) {
  return Boolean(calendarPauseForDay(presence, campusId, day, lessons));
}

/** An activated future term is not a school day. A campus closure overrides it. */
export function attendanceCalendarOpen(presence: KhposPresenceWorkspace, campusId: string | null, day: string, lessons = false) {
  if (calendarPauses(presence, campusId, day, lessons)) return false;
  // Older snapshots have no calendar field; individual period dates still guard
  // their reminders. A current server response with no matching term is closed.
  if (!presence.calendarTerms) return true;
  return presence.calendarTerms.some(term =>
    (term.campus_id === null || term.campus_id === campusId) &&
    term.status === "active" && term.start_date <= day && term.end_date >= day);
}

export function scheduledPeriodToday(presence: KhposPresenceWorkspace, period: KhposPresencePeriod) {
  const day = presence.localDay;
  return period.termActive && isToday(day, period.weekday) &&
    (!period.termStartDate || period.termStartDate <= day) &&
    (!period.termEndDate || period.termEndDate >= day) &&
    attendanceCalendarOpen(presence, period.campusId, day, true);
}

export function attendanceReminderDay(presence: KhposPresenceWorkspace, campusId?: string | null) {
  const day = presence.localDay;
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  const campuses = campusId ? [campusId] : presence.campuses.map(campus => campus.id);
  return campuses.some(campus => attendanceCalendarOpen(presence, campus, day) &&
    (weekday >= 1 && weekday <= 6 ||
      presence.periods.some(period => period.campusId === campus && scheduledPeriodToday(presence, period))));
}

/**
 * A recurring weekly slot stays on the timetable even if a particular
 * historical occurrence was cancelled for midterm. Display the next nominal
 * slot; authorisation and future calendar checks still happen on its date.
 */
export function nextRegularLessonDay(localDay: string, weekday: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDay) || !Number.isInteger(weekday) || weekday < 1 || weekday > 7)
    return null;
  const date = new Date(localDay + "T12:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== localDay) return null;
  const today = date.getUTCDay() || 7;
  const diff = (weekday - today + 7) % 7;
  date.setUTCDate(date.getUTCDate() + (diff || 7));
  return date.toISOString().slice(0, 10);
}

export function openClassToday(presence: KhposPresenceWorkspace) {
  return presence.periods.find(period =>
    period.teacherUserId === presence.userId && period.session && !period.session.out
  );
}

export function missedClassCheckouts(presence: KhposPresenceWorkspace) {
  return presence.openClassSessions.filter(session => session.date < presence.localDay);
}

export function attendanceSteps(
  presence: KhposPresenceWorkspace,
  nowMs: number,
): AttendanceStep[] {
  if (!presence.pilotEnabled || !presence.staff ||
      !presence.localDay || lagosLocalDay(nowMs) !== presence.localDay) return [];

  const today = presence.localDay;
  const myPeriods = presence.periods
    .filter((period) => period.teacherUserId === presence.userId &&
      isToday(today, period.weekday) && (period.session || scheduledPeriodToday(presence, period)))
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  const schoolDay = attendanceReminderDay(presence, presence.staff.campusId) ||
    myPeriods.some(period => scheduledPeriodToday(presence, period));
  if (!schoolDay && !presence.todayPresence && !myPeriods.some(period => period.session)) return [];

  const at = (clock: string) => schoolClockMs(today, clock);
  const starts = myPeriods.filter(p => scheduledPeriodToday(presence, p)).map((p) => at(p.start)).filter(Number.isFinite);
  const ends = myPeriods.filter(p => scheduledPeriodToday(presence, p)).map((p) => at(p.end)).filter(Number.isFinite);
  // Do not invent common opening and closing times for all partner schools.
  // Use a teacher's actual scheduled lesson times. Without a schedule,
  // manual attendance remains available but there are no invented deadlines.
  const schoolStart = starts.length ? Math.min(...starts) - HALF_HOUR : null;
  const schoolEnd = ends.length ? Math.max(...ends) : null;
  const arrival = presence.todayPresence;
  const checkedIn = Boolean(arrival?.in);
  const checkedOut = Boolean(arrival?.out);
  const openClass = openClassToday(presence);
  const previousClass = openClass ? { id: openClass.id, label: `${openClass.subject} · ${openClass.class}` } : undefined;

  const result: AttendanceStep[] = [];
  result.push({
    id: `attendance:school-in:${today}`,
    kind: "school_in",
    title: "School check-in",
    instruction: checkedIn ? "Your arrival time has been saved." :
      "When you arrive at school, record your arrival. This does not mark a class as taught.",
    actionLabel: checkedIn ? "Arrival recorded" : "Record school arrival",
    status: checkedIn ? "done" : schoolStart === null ? "ready" : nowMs >= schoolStart ? "due" : "upcoming",
    dueAt: schoolStart === null ? null : stamp(nowMs, schoolStart),
    recordedAt: arrival?.in ?? null,
    periodId: null, classLabel: null, schedule: null,
    urgent: !checkedIn && schoolStart !== null && nowMs >= schoolStart + HALF_HOUR,
  });

  for (const period of myPeriods) {
    const label = `${period.subject} · ${period.class}`;
    const start = at(period.start), end = at(period.end);
    const session = period.session;
    const checkedClassIn = Boolean(session?.in);
    const checkedClassOut = Boolean(session?.out);
    let inStatus: AttendanceStepStatus;
    if (checkedClassIn) inStatus = "done";
    else if (nowMs > end + HALF_HOUR) inStatus = "missed";
    else if (nowMs < start - HALF_HOUR) inStatus = "upcoming";
    else if (checkedOut || !checkedIn || previousClass) inStatus = "blocked";
    else inStatus = "due";
    result.push({
      id: `attendance:class-in:${today}:${period.id}`,
      kind: "class_in",
      title: `Class check-in · ${label}`,
      instruction: checkedClassIn ? "The time you started this class is saved." :
        inStatus === "missed" ? "The class check-in time has passed. Tell your School Guardian." :
        inStatus === "blocked" ? (previousClass ? `Finish ${previousClass.label} before starting this class.` :
          "Record your school arrival before starting this class.") :
        "When you begin this scheduled class, record the actual starting time.",
      actionLabel: checkedClassIn ? "Class start recorded" : "Start this class",
      status: inStatus, dueAt: stamp(nowMs, start - HALF_HOUR),
      recordedAt: session?.in ?? null, periodId: period.id,
      classLabel: label, schedule: `${period.start}–${period.end}`,
      previousClass: inStatus === "blocked" ? previousClass : undefined,
      urgent: inStatus === "due" && nowMs > start + 10 * 60_000,
    });

    let outStatus: AttendanceStepStatus;
    if (checkedClassOut) outStatus = "done";
    else if (!checkedClassIn) outStatus = "blocked";
    else if (!scheduledPeriodToday(presence, period)) outStatus = "ready";
    else if (nowMs >= end) outStatus = "due";
    else outStatus = "upcoming";
    result.push({
      id: `attendance:class-out:${today}:${period.id}`,
      kind: "class_out",
      title: `Class check-out · ${label}`,
      instruction: checkedClassOut ? "The class finish time and lesson outcome are saved." :
        !checkedClassIn ? "Record the class start before you can finish the class." :
        "When the class ends, record your finish time, what you taught and the lesson outcome.",
      actionLabel: checkedClassOut ? "Class finish recorded" : "Finish class and record lesson",
      status: outStatus, dueAt: stamp(nowMs, end),
      recordedAt: session?.out ?? null, periodId: period.id,
      classLabel: label, schedule: `${period.start}–${period.end}`,
      urgent: outStatus === "due" && nowMs >= end + HALF_HOUR,
    });
  }

  const schoolOutStatus: AttendanceStepStatus = checkedOut ? "done" :
    !checkedIn || openClass ? "blocked" : schoolEnd === null ? "ready" : nowMs >= schoolEnd ? "due" : "upcoming";
  result.push({
    id: `attendance:school-out:${today}`,
    kind: "school_out", title: "School check-out",
    instruction: checkedOut ? "Your departure time has been saved." :
      previousClass ? `Finish ${previousClass.label} before leaving school.` :
      !checkedIn ? "Record your school arrival first." :
      "Before you leave school, record your departure. Finish any open class first.",
    actionLabel: checkedOut ? "Departure recorded" : "Record school departure",
    status: schoolOutStatus, dueAt: schoolEnd === null ? null : stamp(nowMs, schoolEnd),
    recordedAt: arrival?.out ?? null, periodId: null, classLabel: null, schedule: null,
    previousClass: schoolOutStatus === "blocked" ? previousClass : undefined,
    urgent: schoolOutStatus === "due" && schoolEnd !== null && nowMs > schoolEnd + HALF_HOUR,
  });
  return result;
}

export function dueAttendanceSteps(steps: AttendanceStep[]) {
  return steps.filter((step) => step.status === "due" && (step.kind !== "class_out" || step.urgent));
}
