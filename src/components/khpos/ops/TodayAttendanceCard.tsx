"use client";


import { focusActionDestination } from "@/components/khpos/actionDestination";
import { ActionFeedback } from "./ActionFeedback";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, School, BookOpenCheck } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { announceKhposActivityChanged, KHPOS_ACTIVITY_CHANGED } from "@/lib/khpos/ops/action-events";
import { attendanceSteps, attendanceReminderDay, type AttendanceStep } from "@/lib/khpos/ops/attendance-guidance";
import type { KhposPresenceWorkspace } from "@/lib/khpos/ops/presence";

import { AttendanceSaveUnconfirmed, isSchoolAttendance, saveSchoolAttendance, type AttendanceWriteResponse } from "@/lib/khpos/ops/attendance-save";
import { createAttendanceRefreshGate } from "@/lib/khpos/ops/attendance-refresh";
import { useAttendanceLocation } from "@/components/khpos/useAttendanceLocation";
import { AttendanceLocationEvidence } from "@/components/khpos/AttendanceLocationEvidence";

function recordedAt(value: string | null) {
  return value ? new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value)) : "Not recorded";
}

function statusLabel(step: AttendanceStep) {
  switch (step.status) {
    case "done": return "Recorded";
    case "due": return "Do this now";
    case "blocked": return "Finish the step before this";
    case "ready": return "Record when it happens";
    case "missed": return "Check-in window closed";
    default: return "Not due yet";
  }
}

function AttendanceRow({
  step, organisationId, busy, onRecord, onFinish,
}: {
  step: AttendanceStep; organisationId: string; busy: boolean;
  onRecord: (kind: "school_in" | "school_out" | "class_in", periodId: string | null) => void;
  onFinish?: (periodId: string, outcome: string, topic: string) => void;
}) {
  const lessonUrl = `/khpos/${organisationId}/teaching-presence?tab=lessons${step.periodId ? "&period=" + encodeURIComponent(step.periodId) : ""}`;
  const schoolUrl = `/khpos/${organisationId}/teaching-presence?tab=day`;
  const direct = step.kind === "school_in" || step.kind === "school_out" || step.kind === "class_in";
  const canRecord = direct && step.status !== "done" && step.status !== "missed" &&
    (step.kind === "school_in" || step.kind === "school_out"
      ? step.status !== "blocked"
      : step.status === "due");
  const destination = step.kind.startsWith("class") ? lessonUrl : schoolUrl;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-black text-slate-900">{step.title}</p>
          {step.schedule && <p className="mt-1 text-xs text-slate-600">Scheduled: {step.schedule} (Nigeria time)</p>}
        </div>
        <span className={"rounded-full px-3 py-1 text-xs font-bold " +
          (step.status === "done" ? "bg-emerald-50 text-emerald-800" :
            step.status === "due" ? "bg-amber-100 text-amber-900" :
            step.status === "missed" ? "bg-rose-50 text-rose-800" :
            "bg-slate-100 text-slate-700")}>{statusLabel(step)}</span>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{step.instruction}</p>
      {step.recordedAt && (
        <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="size-4" /> Recorded: {recordedAt(step.recordedAt)}
        </p>
      )}
      {step.status !== "done" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canRecord && step.kind !== "school_out" &&
            <button type="button" disabled={busy} onClick={() => onRecord(step.kind as "school_in" | "class_in", step.periodId)}
              className="rounded-full bg-brand-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50">
              {busy ? "Saving attendance…" : step.actionLabel}
            </button>}
          {canRecord && step.kind === "school_out" &&
            <button type="button" disabled={busy} onClick={() => onRecord("school_out", null)}
              className="rounded-full bg-slate-900 px-4 py-2 text-xs font-black text-white disabled:opacity-50">
              {busy ? "Saving attendance…" : "Record school departure"}
            </button>}
          {step.previousClass ? (
            <button type="button" className="rounded-full border border-slate-300 px-4 py-2 text-xs font-black text-slate-800"
              onClick={() => {
                const checkout = document.getElementById(`finish-class-${step.previousClass?.id}`);
                if (checkout instanceof HTMLDetailsElement) {
                  checkout.open = true;
                  focusActionDestination(checkout);
                }
              }}>Finish previous class</button>
          ) : step.kind === "class_out" && step.periodId && onFinish ? (
            <details id={`finish-class-${step.periodId}`} tabIndex={-1} className="w-full">
              <summary className="cursor-pointer text-sm font-bold text-brand-800">{step.urgent ? "Finish previous class" : "Finish lesson"}</summary>
              <form className="mt-3 grid gap-2" onSubmit={event => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                onFinish(step.periodId!, String(fields.get("outcome")), String(fields.get("topic")).trim());
              }}>
                <label className="grid gap-1 text-sm">Topic taught
                  <input name="topic" maxLength={200} className="rounded-lg border px-3 py-2" />
                </label>
                <label className="grid gap-1 text-sm">Lesson outcome
                  <select name="outcome" className="rounded-lg border bg-white px-3 py-2">
                    <option value="completed">Completed</option>
                    <option value="partial">Partly completed</option>
                    <option value="not_held">Could not hold</option>
                  </select>
                </label>
                <button type="submit" disabled={busy} className="justify-self-start rounded-full bg-brand-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                  Save class check-out
                </button>
              </form>
            </details>
          ) : <Link href={destination} className="rounded-full border border-slate-300 px-4 py-2 text-xs font-black text-slate-800">
            {step.kind === "class_out" ? "Finish lesson" : step.status === "missed" ? "Open attendance help" : "Open attendance"}
          </Link>}
        </div>
      )}
    </div>
  );
}

export function TodayAttendanceCard({ organisationId }: { organisationId: string }) {
  const refreshGate = useRef(createAttendanceRefreshGate());
  const locationCapture = useAttendanceLocation();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [presence, setPresence] = useState<KhposPresenceWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsStatusCheck, setNeedsStatusCheck] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [campusId, setCampusId] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    const read = refreshGate.current.startCoalescedRead();
    if (read === null) return;
    if (!supabase) { setError("Sign in to see school attendance."); setLoading(false); refreshGate.current.finishRead(read); return; }
    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Your session has ended. Sign in to continue.");
      const response = await fetch(`/api/khpos/ops/presence/${organisationId}`, {
        headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store",
      });
      const body = await response.json() as { ok?: boolean; workspace?: KhposPresenceWorkspace; error?: string };
      if (!response.ok || !body.ok || !body.workspace) throw new Error(body.error || "School attendance could not load.");
      if (!refreshGate.current.canApplyRead(read)) return;
      setPresence(body.workspace);
      setNeedsStatusCheck(false);
      setCampusId((current) => current || body.workspace?.staff?.campusId || body.workspace?.campuses[0]?.id || "");
      setError("");
    } catch (cause) {
      if (refreshGate.current.canApplyRead(read)) setError(cause instanceof Error ? cause.message : "Could not load school attendance.");
    } finally {
      if (refreshGate.current.canApplyRead(read)) setLoading(false);
      refreshGate.current.finishRead(read);
    }
  }, [organisationId, supabase]);

  useEffect(() => {
    const initial = window.setTimeout(() => { void load(); }, 0);
    const clock = window.setInterval(() => { setNowMs(Date.now()); }, 60_000);
    let lastFocusRefresh = 0;
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      setNowMs(now);
      if (now - lastFocusRefresh < 2_000) return;
      lastFocusRefresh = now;
      void load();
    };
    const onVisibility = () => { if (document.visibilityState === "visible") onFocus(); };
    const onActivity = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.organisationId === organisationId) {
        void load();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(KHPOS_ACTIVITY_CHANGED, onActivity);
    return () => {
      window.clearTimeout(initial); window.clearInterval(clock);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(KHPOS_ACTIVITY_CHANGED, onActivity);
    };
  }, [load, organisationId]);

  async function record(kind: "school_in" | "school_out" | "class_in" | "class_out", periodId: string | null, lesson?: { outcome: string; topic: string }) {
    if (!supabase || !presence || busy || (needsStatusCheck && isSchoolAttendance(kind))) return;
    if (kind === "school_out" && !window.confirm("Are you leaving school now? Your departure time will be recorded.")) return;
    if (!refreshGate.current.beginWrite()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (kind === "school_in" || kind === "school_out") setNotice("Getting your location before saving attendance…");
      const location = kind === "school_in" || kind === "school_out" ? await locationCapture.capture() : undefined;
      if (location === null) { setNotice(""); return; }
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Your session has ended. Sign in again.");
      const url = `/api/khpos/ops/presence/${organisationId}`;
      const init: RequestInit = {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: kind, ...(location ? { location } : {}), ...(kind === "school_in" ? { campusId } : {}),
          ...(periodId ? { periodId } : {}), ...lesson }),
      };
      const body: AttendanceWriteResponse = isSchoolAttendance(kind)
        ? await saveSchoolAttendance({ url, init, mode: kind, before: presence, campus: campusId })
        : await fetch(url, init).then(async response => {
          const value = await response.json() as AttendanceWriteResponse;
          if (!response.ok) throw new Error(value.error || "Attendance could not be recorded.");
          return value;
        });
      if (!body.ok || !body.workspace) throw new Error(body.error || "Attendance could not be recorded.");
      setPresence(body.workspace);
      setNowMs(Date.now());
      setNotice(body.checkInNotice ?? (body.alreadyRecorded ? (kind === "class_out" ? "Class check-out was already recorded." : "Class check-in was already recorded.") :
        kind === "school_in" ? "School arrival saved with date and time." :
        kind === "school_out" ? "School departure saved with date and time." : kind === "class_out" ? "Class finish saved." : "Class start saved with date and time."));
      announceKhposActivityChanged(organisationId);
    } catch (cause) {
      if (cause instanceof AttendanceSaveUnconfirmed) {
        if (cause.workspace) setPresence(cause.workspace);
        setNeedsStatusCheck(true);
      }
      setNotice("");
      setError(cause instanceof Error ? cause.message : "Attendance could not be saved. Please try again.");
    } finally { refreshGate.current.finishWrite(); setBusy(false); setLoading(false); }
  }

  const steps = presence ? attendanceSteps(presence, nowMs) : [];
  const schoolSteps = steps.filter((step) => step.kind === (presence?.todayPresence?.in ? "school_out" : "school_in") && step.status !== "done");
  const finishByPeriod = new Map(steps.filter(step => step.kind === "class_out").map(step => [step.periodId, step]));
  const classSteps = steps.filter(step => step.kind === "class_in").map(start => {
    const finish = finishByPeriod.get(start.periodId);
    const current = start.status === "done" && finish ? finish : start;
    return { ...current, title: current.classLabel ?? current.title };
  }).sort((a, b) => Number(b.kind === "class_out" && b.urgent) - Number(a.kind === "class_out" && a.urgent));
  const due = steps.filter((step) => step.status === "due").length;
  const done = steps.filter((step) => step.status === "done").length;
  const classCount = classSteps.length;
  const schoolUrl = `/khpos/${organisationId}/teaching-presence`;

  return (
    <section aria-label="Today's school attendance and classes" className="rounded-[30px] border border-brand-200 bg-white p-5 shadow-sm sm:p-8">
      {locationCapture.dialog}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-brand-700">Daily attendance</p>
          <h2 className="mt-2 text-2xl font-black text-slate-950">My school day</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Record your arrival at school separately from each class you teach. Finish each class before recording your departure from school.
          </p>
          {presence && <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Clock3 className="size-4" /> School date: {presence.localDay} · Times are recorded in Nigeria time (WAT).
          </p>}
        </div>
        <Link href={schoolUrl} className="rounded-full border border-brand-300 px-4 py-2 text-xs font-black text-brand-800">
          Open full attendance page
        </Link>
      </div>
      {loading && <p role="status" className="mt-3 text-sm text-slate-600">Fetching today’s attendance.</p>}
      <ActionFeedback busy={busy} error={error} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      {needsStatusCheck && <button type="button" disabled={busy} onClick={() => void load()}
        className="mt-3 min-h-11 rounded-lg border px-4 py-2 text-sm font-bold">Check attendance status</button>}
      {locationCapture.help}
      {presence && !presence.pilotEnabled && <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Attendance is not yet switched on for your school.</strong>{" "}
        {presence.canEnablePilot ? "Open the attendance page and choose Turn on school attendance to begin." :
          "Ask your school owner to turn on attendance. Reminders will start only after it is enabled."}
        <div className="mt-3"><Link href={schoolUrl} className="font-black underline">Open attendance setup →</Link></div>
      </div>}
      {presence?.pilotEnabled && !presence.staff && <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Your staff profile is not yet active.</strong> Ask your school leader to complete your staff setup before recording attendance.
        <div className="mt-3"><Link href={`/khpos/${organisationId}/people`} className="font-black underline">Open Staff →</Link></div>
      </div>}
      {presence?.pilotEnabled && presence.staff && (
        <>
          <p className="mt-4 text-base font-black text-slate-950">Staff member: {presence.staff.name || "Your staff profile"}</p>
          <p className="mt-2 text-xs leading-5 text-slate-600">Arrival and departure request one location reading with your permission. Only you and authorised attendance leaders can view it. No background tracking. If unavailable, explain why to record attendance.</p>
          {!!presence.previousOpenSchoolAttendance?.length&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"><p className="font-bold">Previous school check-out is unfinished.</p><Link href={`/khpos/${organisationId}/teaching-presence`} className="font-bold text-brand-800 underline">Close the previous school day in My School Day</Link></div>}
          {presence.todayPresence && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p><strong>{presence.todayPresence.out ? "School attendance completed" : "Checked in — record check-out when you leave"}</strong></p>
            <p className="mt-1">Check-in: {recordedAt(presence.todayPresence.in)}</p>
            <p>Check-out: {recordedAt(presence.todayPresence.out)}</p>
            <AttendanceLocationEvidence location={presence.todayPresence.checkInLocation} label="Arrival location"/>
            {presence.todayPresence.out && <AttendanceLocationEvidence location={presence.todayPresence.checkOutLocation} label="Departure location"/>}
          </div>}
          {!attendanceReminderDay(presence, presence.staff.campusId) && !presence.todayPresence && steps.length === 0 &&
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">No school attendance is expected today. School check-in reminders resume on the next open school day. If you are at school for authorised work, use the full attendance page to record your actual arrival.</p>}
          <p className="mt-5 text-sm font-semibold text-slate-700">{due} action{due === 1 ? "" : "s"} due now · {done} recorded</p>
          {schoolSteps.length > 0 &&
            <div className="mt-4">
              <h3 className="mb-3 flex items-center gap-2 text-lg font-black text-slate-900"><School className="size-5 text-brand-700" /> 1. Your school day</h3>
              {!presence.todayPresence && presence.campuses.length > 1 &&
                <label className="mb-4 block max-w-md text-sm font-bold text-slate-800">Which campus are you at?
                  <select className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 font-normal" value={campusId}
                    onChange={(event) => setCampusId(event.target.value)}>
                    <option value="">Choose your campus</option>
                    {presence.campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
                  </select>
                </label>}
              <div className="grid gap-3 lg:grid-cols-2">
                {schoolSteps.map((step) => <AttendanceRow key={step.id} step={step} organisationId={organisationId}
                  busy={busy || needsStatusCheck || (step.kind === "school_in" && (!campusId || Boolean(presence.previousOpenSchoolAttendance?.length)))} onRecord={record} />)}
              </div>
            </div>}
          <div className="mt-6">
            <h3 className="mb-3 flex items-center gap-2 text-lg font-black text-slate-900">
              <BookOpenCheck className="size-5 text-brand-700" /> 2. My lessons today
            </h3>
            {classCount === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
              You have no lessons on your timetable today.
              If you expected a class, ask your school or academic lead to check the timetable.
            </p> : <div className="grid gap-3 lg:grid-cols-2">
              {classSteps.map((step) => <AttendanceRow key={step.id} step={step}
                organisationId={organisationId} busy={busy} onRecord={record}
                onFinish={(periodId, outcome, topic) => void record("class_out", periodId, { outcome, topic })} />)}
            </div>}
          </div>
          <p className="mt-5 rounded-xl bg-brand-50 p-3 text-sm leading-6 text-brand-950">
            <strong>Need phone reminders?</strong> Open the bell icon → <strong>Notification settings</strong> → <strong>Enable device alerts</strong>.
            Reminders appear only for actions that are due, and stop once you record them.
          </p>
        </>
      )}
    </section>
  );
}
