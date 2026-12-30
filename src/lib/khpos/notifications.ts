import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import { teacherAttendanceAlerts } from "@/lib/khpos/ops/teacher-attendance";
import { learnerRegisterAlerts } from "@/lib/khpos/ops/learner-register";
import { getMeetingAlerts } from "@/lib/khpos/ops/meetings";
import { getReportAlerts } from "@/lib/khpos/reports";
import { getNetworkImprovementAlerts } from "@/lib/khpos/network-improvement-alerts";
import { getAnnouncementAlerts } from "@/lib/khpos/announcements";
import { getKhposAttention } from "@/lib/khpos/ops/attention";
import { getAssessmentAlerts, getPresenceWorkspace } from "@/lib/khpos/ops/presence";
import { attendanceSteps, calendarPauses, dueAttendanceSteps, lagosLocalDay, missedClassCheckouts, schoolClockMs } from "@/lib/khpos/ops/attendance-guidance";

export type KhposAlert = {
  id: string;
  title: string;
  detail: string;
  href: string;
  dueAt: string | null;
  urgent: boolean;
  level: "urgent" | "action" | "watch";
  category: string;
};

async function retryClockSkew<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/JWT issued at future/i.test(error.message)
    ) {
      throw error;
    }

    await new Promise((resolve) => setTimeout(resolve, 750));
    return operation();
  }
}

export async function getPolicyAlerts(organisationId: string, userId: string, nowMs: number): Promise<KhposAlert[]> {
  const { data, error } = await rosterServiceClient().rpc("khpos_policy_alerts_server", {
    p_actor: userId, p_school: organisationId, p_day: lagosLocalDay(nowMs),
  });
  if (error || !Array.isArray(data)) return [];
  return (data as {id:string;title:string;detail:string;due:string|null;category:string}[]).map(item => ({
    id:item.id, title:item.title, detail:item.detail,
    href:`/khpos/${organisationId}/library?tab=policies`,
    dueAt:item.due ? new Date(item.due+"T00:00:00+01:00").toISOString() : null,
    urgent:false, level:"action", category:item.category,
  }));
}

export async function getKhposAlerts(
  organisationId: string,
  userId: string,
  nowMs = Date.now(),
  options: { pushOnly?: boolean } = {},
): Promise<KhposAlert[]> {
  const week = nowMs + 7 * 86_400_000;

  // Attendance uses the existing authenticated, school-scoped presence service.
  // A disabled pilot, missing staff identity, or a completed check-in/out
  // produces no attendance reminder. Other operational alerts are unaffected.
  const [attention, attendanceAlerts, announcementAlerts, reportAlerts, meetingAlerts, assessmentAlerts, learnerAlerts, teacherAlerts, networkImprovementAlerts, policyAlerts] = await Promise.all([
    retryClockSkew(() => getKhposAttention(organisationId, userId, nowMs, true, false)),
    retryClockSkew(() =>
    getPresenceWorkspace(organisationId, userId)
  ).then((presence) => {
    const alerts: KhposAlert[] = dueAttendanceSteps(attendanceSteps(presence, nowMs)).map((step) => ({
      id: step.id,
      title: step.title,
      detail: step.instruction,
      href: `/khpos/${organisationId}/teaching-presence?tab=${step.periodId ? "lessons&period=" + step.periodId : "day"}`,
      dueAt: step.dueAt,
      urgent: step.urgent,
      level: step.urgent ? "urgent" as const : "action" as const,
      category: "attendance",
    }));
    // The presence service returns these records only to authorised school leaders.
    const weekday = new Date(presence.localDay + "T12:00:00Z").getUTCDay() || 7;
    const schoolDay = (weekday < 7 || presence.periods.some(period => period.weekday === weekday && period.termActive))
      && !calendarPauses(presence, null, presence.localDay, false);
    const missed = presence.pilotEnabled && schoolDay && presence.localDay === lagosLocalDay(nowMs)
      ? missedClassCheckouts(presence) : [];
    const due = schoolClockMs(presence.localDay, "00:00");
    if (missed.length && Number.isFinite(due)) {
      alerts.push({
        id: `attendance:missed-checkouts:${organisationId}:${presence.localDay}`,
        title: "Review missed class checkouts",
        detail: `${missed.length} class session${missed.length === 1 ? " is" : "s are"} still open from previous school dates.`,
        href: `/khpos/${organisationId}/teaching-presence?tab=leaders&review=missed-checkouts`,
        dueAt: new Date(due).toISOString(),
        urgent: false,
        level: "action",
        category: "attendance",
      });
    }
    return alerts;
  }).catch(() => [] as KhposAlert[]),
    getAnnouncementAlerts(organisationId, userId).catch(() => []),
    getReportAlerts(organisationId, userId).catch(() => []),
    getMeetingAlerts(organisationId, userId, nowMs).catch(() => []),
    getAssessmentAlerts(organisationId, userId, lagosLocalDay(nowMs), nowMs).catch(() => []),
    learnerRegisterAlerts(organisationId, userId, lagosLocalDay(nowMs)).catch(() => []),
    teacherAttendanceAlerts(organisationId, userId, lagosLocalDay(nowMs)).catch(() => []),
    // These categories are always excluded by pushEligibleAlerts. Avoid their
    // database work during a background delivery pass; in-app alerts stay full.
    options.pushOnly ? Promise.resolve([]) : Promise.resolve().then(() => getNetworkImprovementAlerts(organisationId, userId)).catch(() => []),
    options.pushOnly ? Promise.resolve([]) : getPolicyAlerts(organisationId,userId,nowMs).catch(() => []),
  ]);
  const workAlerts: KhposAlert[] = attention.items
    .filter((item) => {
      if (item.severity === "critical" || item.severity === "high") return true;
      if (!item.dueAt) return item.kind === "verification";
      const due = Date.parse(item.dueAt);
      return Number.isFinite(due) && due <= week;
    })
    .map((item) => {
      const due = item.dueAt ? Date.parse(item.dueAt) : Number.NaN;
      const overdue = Number.isFinite(due) && due < nowMs;
      const urgent =
        item.severity === "critical" ||
        (item.severity === "high" && overdue);
      const level: KhposAlert["level"] = urgent
        ? "urgent"
        : item.severity === "high" || item.severity === "medium"
          ? "action"
          : "watch";

      return {
        id: item.id,
        title: item.title,
        detail: item.detail,
        href: item.href,
        dueAt: item.dueAt,
        urgent,
        level,
        category: item.kind,
      };
    })
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        (a.level === "action" ? -1 : 1) -
          (b.level === "action" ? -1 : 1) ||
        (Date.parse(a.dueAt ?? "") || Number.MAX_SAFE_INTEGER) -
          (Date.parse(b.dueAt ?? "") || Number.MAX_SAFE_INTEGER),
    );
  return [...policyAlerts, ...networkImprovementAlerts, ...teacherAlerts, ...learnerAlerts, ...assessmentAlerts, ...meetingAlerts, ...reportAlerts, ...announcementAlerts, ...attendanceAlerts, ...workAlerts].sort((a, b) =>
    Number(b.urgent) - Number(a.urgent) ||
    (Date.parse(a.dueAt ?? "") || Number.MAX_SAFE_INTEGER) - (Date.parse(b.dueAt ?? "") || Number.MAX_SAFE_INTEGER));
}

export function pushEligibleAlerts(
  alerts: KhposAlert[],
  nowMs = Date.now(),
): KhposAlert[] {
  const tomorrow = nowMs + 24 * 60 * 60 * 1000;

  return alerts.filter((alert) => {
    if (alert.category === "policy_acknowledgement" || alert.category === "policy_review") return false; // In-app reminders; no repeated push spam.
    if (alert.category === "network_improvement") return false; // In-app only until network push approval.
    if (alert.category === "announcement") return alert.urgent;
    if (alert.urgent) return true;
    if (alert.category === "school_report") return alert.level === "action";
    if (alert.level !== "action") return false;
    if (!alert.dueAt) return alert.category === "verification";
    const due = Date.parse(alert.dueAt);
    return Number.isFinite(due) && due <= tomorrow;
  });
}
