"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import { CustodianInvestorReportsPanel } from "@/components/khpos/ops/CustodianInvestorReportsPanel";

import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ops/ActionFeedback";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { TapChoices } from "./TapChoices";
import { quickReportTemplates, visibleReportFields, visibleReportPayload } from "@/lib/khpos/quick-forms";
import { composeSchoolReport } from "@/lib/khpos/writing-assistant";
import type { EvidencePrefill } from "@/lib/khpos/report-prefill";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { KHPOS_ACTIVITY_CHANGED } from "@/lib/khpos/ops/action-events";
import { createActivityBurstRefresh } from "@/lib/khpos/ops/attendance-refresh";
import type {
  ReportField,
  ReportType,
  SchoolReport,
  ReportsWorkspace as Workspace,
} from "@/lib/khpos/reports";

const field =
  "mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-950";
const button =
  "inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold disabled:opacity-40";
const primary =
  button
    .replace("border-slate-300", "border-brand-700")
    .replace("bg-white", "bg-brand-700") + " text-white";
const dateOnly = (v: string) =>
  new Date(v + "T12:00:00Z").toLocaleDateString("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  });
const time = (v: string) =>
  new Date(v).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  });
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const standardFields: ReportField[] = quickReportTemplates[0].fields;
const frequencies = [
  ["one_off", "One-off / repeatable log"],
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["termly", "Termly"],
  ["yearly", "Yearly"],
  ["custom_days", "Every N days"],
] as const;

export function ReportsWorkspace({
  organisationId,
  compact = false,
}: {
  organisationId: string;
  compact?: boolean;
}) {
  const [data, setData] = useState<Workspace | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [typeFilter, setTypeFilter] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [offset, setOffset] = useState(0),
    [tab, setTab] = useState("reports");
  const [detail, setDetail] = useState<Workspace | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [editor, setEditor] = useState<ReportType | null | false>(false);
  const [replacingSchedule, setReplacingSchedule] = useState(false);
  const [listWarning, setListWarning] = useState("");
  const [refreshNeededFor, setRefreshNeededFor] = useState<string | null>(null);
  const dirtyReport = useRef(false);
  const writeInProgress = useRef(false);
  const setDirtyReport = useCallback((dirty: boolean) => { dirtyReport.current = dirty; }, []);
  function mayLeaveReport() {
    return !writeInProgress.current && (!dirtyReport.current || window.confirm("Leave this report without saving your changes?"));
  }
  const deepLinkHandled = useRef(false);
  const listRequest = useRef(0);
  const endpoint = `/api/khpos/reports?school=${organisationId}`;
  const request = useCallback(
    async (input?: Record<string, unknown>, params = "") => {
      const client = createBrowserSupabaseClient(),
        session = (await client?.auth.getSession())?.data.session;
      if (!session) throw new Error("Sign in to use School Reports.");
      const res = await fetch(endpoint + params, {
        method: input ? "POST" : "GET",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        ...(input ? { body: JSON.stringify(input) } : {}),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Reports could not load.");
      if (!input && !body.workspace) throw new Error("Reports could not load.");
      return body as { workspace: Workspace; id?: string; saved?: boolean };
    },
    [endpoint],
  );
  const params = compact
    ? "&summary=1"
    : `&view=${tab === "review" ? "review" : "mine"}&q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}&offset=${offset}&type=${typeFilter}&from=${from}&to=${to}`;
  const load = useCallback(async () => {
    const version=++listRequest.current;
    try {
      const response=await request(undefined, params);
      if(version!==listRequest.current)return;
      setData(response.workspace);
      setListWarning("");
    } catch (cause) {
      if(version!==listRequest.current)return;
      setListWarning(
        cause instanceof Error ? cause.message : "Reports could not load.",
      );
    }
  }, [request, params]);
  useEffect(() => {
    let live = true;
    const version=++listRequest.current;
    const timer = window.setTimeout(() => {
      void request(undefined, params)
        .then((body) => {
          if (live && version===listRequest.current) {
            setData(body.workspace);
            setListWarning("");
            if (!deepLinkHandled.current) {
              deepLinkHandled.current = true;
              const id = new URLSearchParams(window.location.search).get(
                "report",
              );
              if (id) setSelected(id);
            }
          }
        })
        .catch((cause) => {
          if (live && version===listRequest.current) { setData(null); setListWarning(cause.message); }
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [request, params]);
  useEffect(() => {
    const refresh = createActivityBurstRefresh(
      (callback, delay) => window.setTimeout(callback, delay),
      timer => window.clearTimeout(timer),
      () => { if (document.visibilityState === "visible") void load(); },
    );
    const focus = () => { if (document.visibilityState === "visible") refresh.request(); };
    const activity = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.organisationId === organisationId) {
        // A save may complete after an old response started. Do not allow that
        // response to overwrite the fresh write while its new read is queued.
        ++listRequest.current;
        focus();
      }
    };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    window.addEventListener(KHPOS_ACTIVITY_CHANGED, activity);
    const timer = window.setInterval(focus, 30000);
    return () => {
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener(KHPOS_ACTIVITY_CHANGED, activity);
      window.clearInterval(timer);
      refresh.dispose();
    };
  }, [load, organisationId]);
  useEffect(() => {
    if (!selected) return;
    let live = true;
    void request(undefined, `&report=${selected}`)
      .then((body) => {
        if (live) {
          setDetail(body.workspace);
          if(body.workspace.items[0]?.canReview && !body.workspace.items[0]?.isMine) setTab("review");
        }
      })
      .catch((cause) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, [selected, request]);
  useEffect(() => {
    if (selected && detail)
      document
        .getElementById("report-detail")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, detail]);
  useEffect(() => {
    if (editor !== false)
      document
        .getElementById("report-type-editor")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editor]);
  async function refreshSavedReport(id: string) {
    try {
      const result = await request(undefined, `&report=${encodeURIComponent(id)}`);
      setDetail(result.workspace);
      setRefreshNeededFor(null);
    } catch {
      // The write was acknowledged. Keep the success and only offer to reload.
      setRefreshNeededFor(id);
    }
  }
  async function act(input: Record<string, unknown>) {
    const refreshId = selected && !["create", "type_save", "type_status", "type_delete"].includes(String(input.mode)) ? selected : null;
    if (writeInProgress.current || (refreshId && refreshNeededFor === refreshId)) return false;
    writeInProgress.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      ++listRequest.current;
      const body = await request(input, params);
      ++listRequest.current;
      if (body.workspace) {
        setData(body.workspace);
        setListWarning("");
      } else if (body.saved) {
        setListWarning("Your action was saved, but the report list could not refresh.");
      } else throw new Error("The server did not confirm the report action.");
      if (input.mode === "create" && body.id) {
        setSelected(body.id);
        setTab("reports");
      }
      if (refreshId && ["save", "submit"].includes(String(input.mode))) setDirtyReport(false);
      if (input.mode === "type_save" || input.mode === "type_delete") { setEditor(false); setReplacingSchedule(false); }
      setNotice(
        input.mode === "type_delete"
          ? "Schedule removed. Existing report history has been retained."
          : input.mode === "save"
          ? "Draft saved."
          : input.mode === "submit"
            ? "Report submitted to its designated reviewer."
            : input.mode === "return"
              ? "Returned to its author. Corrections remain private until resubmitted."
              : "Saved. The reporting history has been retained.",
      );
      if (refreshId) await refreshSavedReport(refreshId);
      window.dispatchEvent(
        new CustomEvent(KHPOS_ACTIVITY_CHANGED, { detail: { organisationId } }),
      );
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Report action failed.",
      );
      return false;
    } finally {
      writeInProgress.current = false;
      setBusy(false);
    }
  }
  const summary = data?.summary;
  if (compact)
    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">My reports & reviews</h2>
          <Link className={button} href={`/khpos/${organisationId}/reports`}>
            Open Reports
          </Link>
        </div>
        {error || listWarning ? (
          <p className="text-sm text-amber-900">
            Reports could not load. Open Reports to retry.
          </p>
        ) : !summary ? (
          <p role="status" className="text-sm text-slate-600">Fetching report information.</p>
        ) : (
          <p className="text-sm text-slate-700">
            {summary.open} to complete · {summary.overdue} overdue ·{" "}
            {summary.review} awaiting your review
          </p>
        )}
        {!!data?.tasks?.length && (
          <ul className="space-y-2" aria-label="Your reporting actions">
            {data.tasks.slice(0, 5).map(task => (
              <li key={task.id} className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold">{task.title}</p>
                <p className="text-sm text-slate-600">{dateOnly(task.period_start)} – {dateOnly(task.period_end)} · Due {time(task.due_at)}</p>
                <Link className={button + " mt-2"} href={`/khpos/${organisationId}/reports?report=${task.id}`}>
                  {task.canReview && task.status === "submitted" ? "Review report" : task.status === "returned" ? "Correct report" : "Complete report"}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  const chosen = detail?.items[0];
  return (
    <main className="khpos-interface-page mx-auto max-w-7xl space-y-6 p-4 pb-16 sm:p-6">
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={notice ?? ""} onDismiss={() => { setError(""); setNotice(""); }} />
      <header className="khpos-interface-card space-y-3 p-5 sm:p-7">
        <p className="text-xs font-black uppercase tracking-widest text-brand-700">
          School operations
        </p>
        <h1 className="text-3xl font-black text-slate-950">Reports</h1>
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Daily, weekly, monthly, termly and one-off reporting in one place.
          Complete the reports assigned to your position, then send them to
          their designated reviewer.
        </p>
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          Use Safeguarding and People workflows for confidential case details.
          Report content here is visible only to its current owner and
          designated reviewer. Templates and reporting totals can be managed by
          authorised school leaders.
        </p>

      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900"
        >
          {error}
          <button
            className="ml-3 min-h-11 underline"
            onClick={() => void load()}
          >
            Retry
          </button>
        </p>
      )}
      {listWarning && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        {listWarning} <button type="button" className="min-h-11 underline" onClick={() => void load()}>Reload report list</button>
      </p>}
      <CustodianInvestorReportsPanel organisationId={organisationId} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["To complete", summary?.open],
          ["Overdue", summary?.overdue],
          ["To review", summary?.review],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border bg-white p-4">
            <p className="text-xs font-bold text-slate-600">{label}</p>
            <p className="mt-1 text-2xl font-black">{value ?? "—"}</p>
          </div>
        ))}
      </div>
      <section className="khpos-interface-card p-3 sm:p-4" aria-label="Report sections">
        <p className="px-1 text-[11px] font-black uppercase tracking-[0.13em] text-slate-600">Report sections</p>
        <nav aria-label="Report views" className="khpos-horizontal-nav mt-2 flex-wrap">
        {[
          ["reports", "My reports"],
          ["review", "Reports to review"],
          ["log", "Log a report"],
          ["types", "Report types & schedules"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            className={"inline-flex min-h-11 items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-bold transition " + (tab === key ? "border-brand-700 bg-brand-700 text-white shadow-sm" : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50")}
            onClick={() => {
              if (!mayLeaveReport()) return;
              setRefreshNeededFor(null);
              ++listRequest.current;
              setData(null);setStatus("");setOffset(0);
              setTab(key);
              setEditor(false);
              setReplacingSchedule(false);
              setSelected(null);
              setDetail(null);
            }}
          >
            {label}
          </button>
        ))}
        </nav>
      </section>
      {(tab === "reports" || tab === "review") && (
        <>
          <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-950">{tab === "review" ? "Reviewer inbox: only reports submitted to your authorised reviewer role and scope. Unsubmitted drafts are private to their author." : "Your own assigned reports and submitted history. Reports you review for other staff appear separately in Reports to review."}</p>
          <form
            className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2"
            onSubmit={(e) => e.preventDefault()}
          >
            <label className="text-sm font-bold">
              Search report title or submitter
              <input
                className={field}
                type="search"
                maxLength={160}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOffset(0);
                }}
              />
            </label>
            <label className="text-sm font-bold">
              Status
              <select
                className={field}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setOffset(0);
                }}
              >
                {[
                  ["", "All"],
                  ["draft", "Draft"],
                  ["submitted", "Submitted"],
                  ["returned", "Returned for correction"],
                  ["accepted", "Accepted"],
                  ["overdue", "Overdue"],
                  ["review", "Awaiting my review"],
                  ["withdrawn", "Withdrawn"],
                ].map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Report type
              <select
                className={field}
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All types</option>
                {data?.types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-bold">
                Period from
                <input
                  type="date"
                  className={field}
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setOffset(0);
                  }}
                />
              </label>
              <label className="text-sm font-bold">
                Period to
                <input
                  type="date"
                  className={field}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setOffset(0);
                  }}
                />
              </label>
            </div>
          </form>
          {selected && (
            <section
              id="report-detail"
              className="scroll-mt-36 rounded-2xl border-2 border-brand-200 bg-white p-4 sm:p-6"
            >
              <div className="mb-4 flex justify-end">
                <button
                  className={button}
                  onClick={() => {
                    if (!mayLeaveReport()) return;
                    setRefreshNeededFor(null);
                    setSelected(null);
                    setDetail(null);
                  }}
                >
                  Close report
                </button>
              </div>
              {refreshNeededFor === selected && (
                <div className="mb-4 space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                  <p role="status">Your action was saved. The report on this screen could not refresh. Reload the report before making more changes.</p>
                  <button type="button" className={button} disabled={busy} onClick={async () => {
                    if (writeInProgress.current) return;
                    writeInProgress.current = true;
                    setBusy(true);
                    try { await refreshSavedReport(selected); }
                    finally { writeInProgress.current = false; setBusy(false); }
                  }}>Reload report</button>
                </div>
              )}
              {chosen && chosen.id === selected ? (
                <ReportEditor
                  organisationId={organisationId}
                  key={`${chosen.id}:${chosen.lock_version}`}
                  report={chosen}
                  history={detail?.history ?? []}
                  busy={busy || refreshNeededFor === selected}
                  onDirtyChange={setDirtyReport}
                  onAction={act}
                />
              ) : (
                detail ? <p className="text-sm">This report is unavailable to your current role or school. Refresh the list or contact your school administrator.</p> : <p role="status" className="text-sm text-slate-600">Fetching report information.</p>
              )}
            </section>
          )}
          {!data ? (
            !error && !listWarning && <LoadingScreen />
          ) : data.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-6 text-sm text-slate-600">
              No reports match this view. A school leader can configure
              reporting under Report types & schedules. One-off reports are
              available under Log a report when a matching type is active.
            </div>
          ) : (
            <div className="space-y-3">
              {<RecordPagination items={data.items} label="Reports" renderItem={(n) => (
                <article
                  key={n.id}
                  className={`rounded-2xl border bg-white p-4 ${n.overdue ? "border-amber-300" : "border-slate-200"}`}
                >
                  <div className="flex flex-wrap justify-between gap-3">
                    <h2 className="font-bold">{n.title}</h2>
                    <span className="text-xs font-bold uppercase">
                      {n.status}
                      {n.overdue ? " · Overdue" : ""}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {n.ownerName}
                    {n.campusName ? ` · ${n.campusName}` : ""}
                    <br />
                    {dateOnly(n.period_start)} – {dateOnly(n.period_end)} · Due{" "}
                    {time(n.due_at)}
                    <br />
                    Reviewer: {n.reviewerTitle}
                  </p>
                  <button
                    type="button"
                    className={button + " mt-3"}
                    onClick={() => {
                      if (selected === n.id || !mayLeaveReport()) return;
                      setRefreshNeededFor(null);
                      setDetail(null);
                      setSelected(n.id);
                    }}
                  >
                    {n.canEdit && ["draft", "returned"].includes(n.status)
                      ? "Complete report"
                      : n.canReview && n.status === "submitted"
                        ? "Review report"
                        : "Open report & history"}
                  </button>
                </article>
              )} />}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{data?.total ?? 0} matching reports · 50 per page</span>
            <button
              className={button}
              disabled={offset === 0 || busy}
              onClick={() => setOffset(Math.max(0, offset - 50))}
            >
              Previous
            </button>
            <button
              className={button}
              disabled={busy || offset + 50 >= (data?.total ?? 0)}
              onClick={() => setOffset(offset + 50)}
            >
              Next
            </button>
          </div>
        </>
      )}
      {tab === "log" && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Log a one-off report</h2>
          <p className="text-sm text-slate-600">
            Choose a report type available to your position. Recurring reports
            are generated automatically in Reports & history.
          </p>
          {data?.types
            .filter(
              (t) =>
                t.status === "active" &&
                t.cadence === "one_off" &&
                t.assignments.length > 0,
            )
            .map((t) => (
              <form
                key={t.id}
                className="space-y-3 rounded-2xl border bg-white p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const [assignmentId,sectionId] = String(f.get("assignment")??"").split("|");
                  void act({
                    mode: "create",
                    typeId: t.id,
                    assignmentId,
                    sectionId:sectionId||null,
                    periodStart: f.get("start"),
                    periodEnd: f.get("end"),
                  });
                }}
              >
                <h3 className="font-bold">{t.title}</h3>
                <p className="whitespace-pre-wrap text-sm text-slate-600">
                  {t.instructions}
                </p>
                <label className="block text-sm font-bold">
                  Submitting as
                  <select name="assignment" required className={field}>
                    <option value="">Choose position and section</option>
                    {t.assignments.flatMap(a => (a.deliveryScopes ?? [{unitId:null,name:null,sectionRouted:false}]).map(s => <option key={a.id+"|"+(s.unitId??"")} value={a.id+"|"+(s.sectionRouted?s.unitId??"":"")}>{a.title}{s.name?" · "+s.name:""}</option>))}
                  </select>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-bold">
                    Period / event start
                    <input
                      name="start"
                      type="date"
                      required
                      defaultValue={today()}
                      className={field}
                    />
                  </label>
                  <label className="text-sm font-bold">
                    Period / event end
                    <input
                      name="end"
                      type="date"
                      required
                      defaultValue={today()}
                      className={field}
                    />
                  </label>
                </div>
                <button disabled={busy} className={primary}>
                  Create draft
                </button>
              </form>
            ))}
          {data &&
            !data.types.some(
              (t) =>
                t.status === "active" &&
                t.cadence === "one_off" &&
                t.assignments.length > 0,
            ) && (
              <p className="rounded-xl bg-slate-50 p-4 text-sm">
                No one-off report type is assigned to your current position. Ask
                your school leader to create the appropriate type and reviewer.
              </p>
            )}
        </section>
      )}
      {tab === "types" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Report types & schedules</h2>
            {!!data?.scopes.length && (
              <button className={primary} onClick={() => { setReplacingSchedule(false); setEditor(null); }}>
                Create report type
              </button>
            )}
          </div>
          <p className="text-sm text-slate-600">
            Define the form once and reuse it. Changes apply to future reports;
            existing reports retain their original form, deadline and reviewer.
            Pausing stops new requests, while existing reports remain
            actionable.
          </p>
          {editor !== false && data && (
            <TypeEditor
              key={`${editor?.id || "new"}:${replacingSchedule}`}
              type={editor}
              replacingSchedule={replacingSchedule}
              workspace={data}
              busy={busy}
              onSave={act}
              onCancel={() => { setReplacingSchedule(false); setEditor(false); }}
            />
          )}
          {data && <RecordPagination preserveDrafts items={data.types.filter(t => !t.deleted_at)} renderItem={(t) => (
            <TypeCard
              key={`${t.id}:${t.version}`}
              type={t}
              roles={data.roles}
              busy={busy}
              onEdit={() => { setReplacingSchedule(false); setEditor(t); }}
              onReplace={() => { setReplacingSchedule(true); setEditor(t); }}
              onAction={act}
            />
          )} />}
          {data && !data.types.some(t => !t.deleted_at) && (
            <p className="rounded-xl bg-slate-50 p-4 text-sm">
              No reporting types yet. Start with the reports your school
              actually needs; avoid asking staff to repeat information already
              logged elsewhere.
            </p>
          )}
        </section>
      )}
    </main>
  );
}

function AnswerField({
  field: f,
  value,
  onChange,
  disabled,
}: {
  field: ReportField;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled: boolean;
}) {
  const string =
    typeof value === "string" || typeof value === "number" ? String(value) : "";
  if (["select", "multiselect", "boolean"].includes(f.type)) return <TapChoices label={f.label} required={f.required} disabled={disabled}
    multiple={f.type === "multiselect"} options={f.type === "boolean" ? ["Yes", "No"] : f.options ?? []}
    value={f.type === "boolean" ? value === true ? "Yes" : value === false ? "No" : "" : value}
    onChange={v => onChange(f.type === "boolean" ? v === "" ? null : v === "Yes" : v)} />;
  return (
    <label className="block text-sm font-bold">
      {f.label}
      {f.required ? " *" : ""}
      {f.type === "textarea" ? (
        <textarea
          rows={4}
          maxLength={12000}
          disabled={disabled}
          className={field}
          value={string}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          disabled={disabled}
          className={field}
          type={
            f.type === "url"
              ? "url"
              : f.type === "number"
                ? "number"
                : f.type === "date"
                  ? "date"
                  : "text"
          }
          step={f.type === "number" ? "any" : undefined}
          maxLength={12000}
          value={string}
          onChange={(e) =>
            onChange(
              f.type === "number"
                ? e.target.value === ""
                  ? null
                  : Number(e.target.value)
                : e.target.value,
            )
          }
        />
      )}
    </label>
  );
}
function ReportEditor({
  organisationId,
  report: n,
  history,
  busy,
  onAction,
  onDirtyChange,
}: {
  report: SchoolReport;
  organisationId: string;
  history: Workspace["history"];
  busy: boolean;
  onAction: (input: Record<string, unknown>) => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [savedPayload, setSavedPayload] = useState(n.payload);
  const [payload, setPayload] = useState(n.payload),
    [note, setNote] = useState(""),
    [confirmation, setConfirmation] = useState<"withdraw" | "return" | null>(
      null,
    );
  const [evidence, setEvidence] = useState<EvidencePrefill | null>(null);
  const [evidenceError, setEvidenceError] = useState("");
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const loadReportEvidence = async () => {
    setEvidenceLoading(true);setEvidenceError("");
    try {
      const client=createBrowserSupabaseClient();
      const token=(await client?.auth.getSession())?.data.session?.access_token;
      if(!token)throw new Error("Sign in again to use evidence pre-fill.");
      const res=await fetch(`/api/khpos/reports/prefill?school=${encodeURIComponent(organisationId)}&report=${encodeURIComponent(n.id)}`,{
        headers:{Authorization:`Bearer ${token}`},cache:"no-store",
      });
      const body=await res.json() as {ok?:boolean;prefill?:EvidencePrefill;error?:string};
      if(!res.ok||!body.ok||!body.prefill)throw new Error(body.error||"Evidence unavailable.");
      setEvidence(body.prefill);
    }catch(error){setEvidence(null);setEvidenceError(error instanceof Error?error.message:"Evidence unavailable.");}
    finally{setEvidenceLoading(false);}
  };
  const applyVerifiedEvidence=()=>{
    if(!evidence?.suggested.length)return;
    // Never replace a person's existing or returned-correction answers.
    setPayload(current=>{
      const copy={...current};
      for(const field of evidence.suggested)if(!String(copy[field.key]??"").trim())copy[field.key]=field.value;
      return copy;
    });
    setProfessionalPreview("");setPreviewCopied(false);
    setEvidenceError("Draft values inserted into empty fields only. Review and save or submit yourself.");
  };
  const [professionalPreview, setProfessionalPreview] = useState("");
  const [professionalError, setProfessionalError] = useState("");
  const [previewCopied, setPreviewCopied] = useState(false);
  const editable = n.canEdit && ["draft", "returned"].includes(n.status);
  const unsaved = editable && JSON.stringify(visibleReportPayload(n.fields, payload)) !== JSON.stringify(visibleReportPayload(n.fields, savedPayload));
  useEffect(() => {
    onDirtyChange(unsaved);
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      onDirtyChange(false);
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved, onDirtyChange]);
  const prepareProfessionalPreview = () => {
    try {
      const fields = visibleReportFields(n.fields, payload);
      setProfessionalPreview(composeSchoolReport({
        title: n.title,
        author: n.ownerName,
        periodStart: dateOnly(n.period_start),
        periodEnd: dateOnly(n.period_end),
        fields,
        payload: visibleReportPayload(n.fields, payload),
      }));
      setProfessionalError("");setPreviewCopied(false);
    } catch (cause) {
      setProfessionalPreview("");
      setProfessionalError(cause instanceof Error?cause.message:"Enter report answers first.");
    }
  };
  async function act(mode: string) {
    const submitted = visibleReportPayload(n.fields, payload);
    if (await onAction({ mode, id: n.id, lockVersion: n.lock_version, payload: submitted, note })) {
      if (mode === "save" || mode === "submit") setSavedPayload(submitted);
    }
  }
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold">{n.title}</h2>
        <p className="mt-2 text-sm text-slate-600">
          {n.ownerName} · {n.status} · Submission {n.revision} · Form version{" "}
          {n.type_version}
          <br />
          {dateOnly(n.period_start)} – {dateOnly(n.period_end)} · Due{" "}
          {time(n.due_at)} (Lagos)
          <br />
          Reviewer: {n.reviewerTitle}
          {n.submitted_at && (
            <>
              <br />
              Submitted {time(n.submitted_at)}
            </>
          )}
        </p>
      </div>
      <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm leading-6">
        {n.instructions ||
          "Complete the fields below with the reporting period’s facts, results and next steps."}
      </p>
      {editable && <p role="status" className={unsaved ? "rounded-xl bg-amber-50 p-3 text-sm text-amber-950" : "text-sm text-slate-700"}>
        {unsaved ? "Unsaved changes. Tap Save draft before leaving this report." : "No unsaved changes."}
      </p>}
      {n.reviewerAvailable && n.status === "submitted" && <p className="text-sm text-slate-700">
        Next: {n.canReview && !n.isMine ? "Review this report and accept it or return it with a reason." : `Waiting for ${n.reviewerTitle} to review.`}
      </p>}
      {editable && n.status === "returned" && <p className="text-sm text-slate-700">Next: Make the requested corrections, then submit the report again.</p>}
      {!n.reviewerAvailable && (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">
          No eligible reviewer currently covers this report. Ask your school
          leader to assign the designated reviewer role to someone covering your
          campus and section. Your draft or submission is retained.
        </p>
      )}
      {n.review_note && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm">
          <strong>Reviewer / withdrawal note:</strong> {n.review_note}
        </p>
      )}
      {editable && (
        <section className="rounded-2xl border border-brand-200 bg-brand-50 p-4">
          <h3 className="font-black text-brand-950">Pre-fill from recorded class sessions · No AI tokens</h3>
          <p className="mt-2 text-sm text-brand-900">Retrieve only the sessions visible to your school account for the current reporting week. No data is invented, and your existing answers are never overwritten.</p>
          <button type="button" disabled={busy||evidenceLoading} onClick={()=>void loadReportEvidence()} className={button+" mt-3 bg-white"}>{evidenceLoading?"Checking evidence…":"Check available lesson records"}</button>
          {evidence&&<div className="mt-3 space-y-2">
            <p className="whitespace-pre-wrap text-sm">{evidence.narrative||"No matching session records found for this reporting period."}</p>
            <p className="text-xs leading-5 text-brand-900">{evidence.caveat}</p>
            <Link href={evidence.sourceHref} className="block text-xs font-bold underline">Review original lesson check-ins</Link>
            {evidence.suggested.length>0&&<button type="button" disabled={busy} onClick={applyVerifiedEvidence} className={button+" bg-white"}>Insert into empty narrative field (review first)</button>}
          </div>}
          {evidenceError&&<p role="status" className="mt-2 text-xs font-semibold text-brand-900">{evidenceError}</p>}
        </section>
      )}
      {visibleReportFields(n.fields, payload).map((f) => (
        <AnswerField
          key={f.key}
          field={f}
          value={payload[f.key]}
          disabled={busy || !editable}
          onChange={(v) => { setPayload((p) => ({ ...p, [f.key]: v })); setProfessionalPreview(""); setPreviewCopied(false); }}
        />
      ))}
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4" aria-label="Professional report preview">
        <h3 className="font-black text-emerald-950">Professional report writer · No AI tokens</h3>
        <p className="mt-2 text-sm text-emerald-950">
          Turn your actual form answers into a structured, professional report locally. Nothing is sent to an AI model. Preview and review before sharing; the governed report answers and submission process remain unchanged.
        </p>
        <button type="button" className={button+" mt-3 bg-white"} disabled={busy}
          onClick={prepareProfessionalPreview}>Prepare professional narrative · Free</button>
        {professionalError&&<p role="alert" className="mt-3 text-sm font-semibold text-rose-800">{professionalError}</p>}
        {professionalPreview&&(
          <div className="mt-4 space-y-2">
            <label className="block text-sm font-bold text-emerald-950">Draft based on recorded answers
              <textarea rows={12} value={professionalPreview} onChange={e=>{setProfessionalPreview(e.target.value);setPreviewCopied(false);}} className={field+" font-normal"} />
            </label>
            <button type="button" className={button+" bg-white"} onClick={async()=>{
              try { await navigator.clipboard.writeText(professionalPreview); setPreviewCopied(true); setProfessionalError(""); }
              catch { setProfessionalError("Copy was unavailable. Select the text above and copy it manually."); }
            }}>{previewCopied?"Copied":"Copy professional narrative"}</button>
            <p className="text-xs leading-5 text-emerald-950">This is a presentation of your answers, not evidence of independently verified outcomes. Do not share confidential learner or personnel details outside authorised channels.</p>
          </div>
        )}
      </section>
      {editable && (
        <div className="flex flex-wrap gap-3">
          <button
            className={button}
            disabled={busy}
            onClick={() => void act("save")}
          >
            Save draft
          </button>
          <button
            className={primary}
            disabled={busy}
            onClick={() => void act("submit")}
          >
            Submit to reviewer
          </button>
        </div>
      )}
      {n.canReview && ["submitted", "accepted"].includes(n.status) && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="font-bold">Review this report</h3>
          <label className="block text-sm font-bold">
            Review / correction note
            <textarea
              rows={3}
              maxLength={3000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={field}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            {n.status === "submitted" && (
              <button
                disabled={busy}
                className={primary}
                onClick={() => void act("accept")}
              >
                Accept report
              </button>
            )}
            <button
              className={button}
              disabled={busy}
              onClick={() => setConfirmation("return")}
            >
              Return for correction
            </button>
          </div>
        </div>
      )}
      {(n.canReview || (n.canEdit && n.occurrence_key.startsWith("log:"))) &&
        ["draft", "returned", "submitted"].includes(n.status) && (
          <button
            className={button}
            disabled={busy}
            onClick={() => setConfirmation("withdraw")}
          >
            Withdraw report
          </button>
        )}
      {confirmation && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="font-bold">
            {confirmation === "withdraw"
              ? "Withdraw this report?"
              : "Return this report for correction?"}
          </h3>
          <p className="text-sm">
            History is retained.{" "}
            {confirmation === "withdraw"
              ? "This will close the report and stop its outstanding reminders."
              : "The owner will be able to edit and resubmit it."}
          </p>
          <label className="block text-sm font-bold">
            Reason (required)
            <textarea
              minLength={5}
              maxLength={3000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={field}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              className={primary}
              disabled={busy || note.trim().length < 5}
              onClick={() => void act(confirmation)}
            >
              Confirm {confirmation === "withdraw" ? "withdrawal" : "return"}
            </button>
            <button className={button} onClick={() => setConfirmation(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <details className="rounded-xl bg-slate-50 p-3">
        <summary className="min-h-11 cursor-pointer font-bold">
          Saved answers & review history ({history.length})
        </summary>
        <div className="space-y-3">
          {<RecordPagination items={history} label="Report history" renderItem={(h) => (
            <article
              key={h.id}
              className="rounded-xl border bg-white p-3 text-sm"
            >
              <p className="font-bold">
                {h.action} · Submission {h.revision} · {time(h.at)}
              </p>
              {h.note && <p className="mt-2 whitespace-pre-wrap">{h.note}</p>}
              {h.payload && Object.keys(h.payload).length > 0 && (
                <details>
                  <summary className="min-h-11 cursor-pointer">
                    Recorded answers
                  </summary>
                  {Object.entries(h.payload).map(([k, v]) => (
                    <p key={k} className="mt-2 whitespace-pre-wrap break-words">
                      <strong>
                        {n.fields.find((f) => f.key === k)?.label || k}:
                      </strong>{" "}
                      {typeof v === "boolean"
                        ? v
                          ? "Yes"
                          : "No"
                        : String(v ?? "")}
                    </p>
                  ))}
                </details>
              )}
            </article>
          )} />}
        </div>
      </details>
    </div>
  );
}

function TypeCard({
  type: t,
  roles,
  busy,
  onEdit,
  onReplace,
  onAction,
}: {
  type: ReportType;
  roles: Workspace["roles"];
  busy: boolean;
  onEdit: () => void;
  onReplace: () => void;
  onAction: (input: Record<string, unknown>) => Promise<boolean>;
}) {
  const [change, setChange] = useState(false),
    [status, setStatus] = useState(t.status),
    [note, setNote] = useState("");
  const [deleting,setDeleting] = useState(false);
  const [deleteReason,setDeleteReason] = useState("");
  return (
    <article className="space-y-3 rounded-2xl border bg-white p-4">
      <h3 className="font-bold">
        {t.title}{" "}
        <span className="text-xs font-normal uppercase">
          · {t.status} · Version {t.version}
        </span>
      </h3>
      <p className="text-sm text-slate-600">
        {t.scopeLabel} · {frequencies.find(([k]) => k === t.cadence)?.[1]}
        {t.cadence === "custom_days" ? ` (${t.interval_days})` : ""} · Owner:{" "}
        {roles.find((r) => r.id === t.owner_role_id)?.title} · Reviewer:{" "}
        {roles.find((r) => r.id === t.reviewer_role_id)?.title}
        <br />Audience: {t.audience_mode === "selected" ? `Selected staff${t.canManage ? ` (${t.audience_assignment_ids?.length ?? 0})` : ""}` : "Everyone in the submitter role"}
        {t.audience_mode === "selected" && t.canManage && !t.audience_assignment_ids?.length && <strong className="block text-amber-800">Select the intended staff before activating this report.</strong>}
        <br />
        Starts {dateOnly(t.start_date)}
        {t.end_date ? ` · Ends ${dateOnly(t.end_date)}` : ""} · Due {t.due_days}{" "}
        day(s) after period end at {t.due_time.slice(0, 5)} Lagos
      </p>
      {t.stats && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm">
          Reporting totals: {t.stats.open} open · {t.stats.overdue} overdue ·{" "}
          {t.stats.submitted} awaiting review · {t.stats.accepted} accepted ·{" "}
          {t.stats.withdrawn} withdrawn
        </p>
      )}
      {t.canManage && (
        <div className="flex flex-wrap gap-3">
          <button className={button} disabled={busy} onClick={onEdit}>
            Edit form, audience & deadlines
          </button>
          <button className={button} type="button" disabled={busy || t.status === "active"} onClick={onReplace} title={t.status === "active" ? "Pause the existing schedule first" : "Create a revised schedule with editable dropdowns"}>Revise scope, roles & frequency</button>
          {t.status === "active" && <p className="w-full text-xs text-slate-600">Pause the schedule before revising its scope, frequency or roles. Previous reports will remain intact.</p>}
          <button
            className={button}
            disabled={busy}
            onClick={() => setChange(!change)}
          >
            Pause / archive / resume
          </button>
          <button type="button" disabled={busy} className={button+" border-rose-300 text-rose-800"} onClick={() => {setDeleting(!deleting);setChange(false);}}>Delete report type & schedule</button>
        </div>
      )}
      {deleting && <form className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-3" onSubmit={async e=>{e.preventDefault();if(!window.confirm("Remove this schedule? Existing reports will remain in history.")) return; if(await onAction({mode:"type_delete",id:t.id,version:t.version,note:deleteReason.trim()}))setDeleting(false);}}>
        <p className="text-sm font-bold text-rose-900">Delete this schedule?</p><p className="text-sm">Unused schedules are permanently removed. If reports already exist, the schedule stops generating new reports and is removed from the schedule list, but existing reports remain available.</p>
        <label className="block text-sm font-bold">Reason<textarea className={field} value={deleteReason} onChange={e=>setDeleteReason(e.target.value)} minLength={5} maxLength={3000} required /></label>
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy||deleteReason.trim().length<5} className={button+" bg-rose-700 text-white"}>Confirm delete</button><button type="button" className={button} onClick={()=>setDeleting(false)}>Cancel</button></div>
      </form>}
      {change && (
        <form
          className="space-y-3 rounded-xl bg-slate-50 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void onAction({
              mode: "type_status",
              id: t.id,
              version: t.version,
              status,
              note,
            });
          }}
        >
          <label className="block text-sm font-bold">
            Status
            <select
              className={field}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as ReportType["status"])
              }
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="block text-sm font-bold">
            Reason
            <textarea
              required
              minLength={5}
              maxLength={3000}
              className={field}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button disabled={busy} className={primary}>
            Save status
          </button>
        </form>
      )}
    </article>
  );
}

function TypeEditor({
  type: t,
  replacingSchedule = false,
  workspace,
  busy,
  onSave,
  onCancel,
}: {
  type: ReportType | null;
  replacingSchedule?: boolean;
  workspace: Workspace;
  busy: boolean;
  onSave: (input: Record<string, unknown>) => Promise<boolean>;
  onCancel: () => void;
}) {
  const lockedSchedule = Boolean(t && !replacingSchedule);
  const [fields, setFields] = useState<ReportField[]>(
      t?.fields ?? standardFields.map((f) => ({ ...f })),
    ),
    [cadence, setCadence] = useState(t?.cadence ?? "weekly");
  const [ownerRole,setOwnerRole]=useState(t?.owner_role_id??"");
  const [audienceMode,setAudienceMode]=useState(t?.audience_mode??"all_role");
  const [audienceIds,setAudienceIds]=useState<string[]>(t?.audience_assignment_ids??[]);
  const scopeIndex = t
    ? workspace.scopes.findIndex(
        (s) => s.campusId === t.campus_id && s.unitId === t.unit_id,
      )
    : 0;
  const [scope, setScope] = useState(Math.max(0, scopeIndex));
  const eligibleRecipients=(workspace.recipients??[]).filter(a=>a.roleId===ownerRole && ((!workspace.scopes[scope]?.campusId || a.campusId===workspace.scopes[scope].campusId) && (!workspace.scopes[scope]?.unitId || a.unitId===workspace.scopes[scope].unitId) || a.sectionScopes?.some(s=>(!workspace.scopes[scope]?.campusId||s.campusId===workspace.scopes[scope].campusId)&&(!workspace.scopes[scope]?.unitId||s.unitId===workspace.scopes[scope].unitId))));
  const activeAudienceIds=audienceIds.filter(id=>eligibleRecipients.some(a=>a.id===id));
  function update(index: number, value: Partial<ReportField>) {
    setFields((old) =>
      old.map((f, i) => (i === index ? { ...f, ...value } : f)),
    );
  }
  return (
    <form
      id="report-type-editor"
      className="scroll-mt-36 space-y-5 rounded-2xl border-2 border-brand-200 bg-white p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          s = workspace.scopes[scope];
        if (!s) return;
        if (replacingSchedule) {
          const previous = workspace.types.find(item => item.id === t?.id);
          if (!previous?.canManage || previous.status === "active") return;
          if (!window.confirm("Create the revised active schedule? The old schedule stays paused or archived and its existing reports remain unchanged.")) return;
        }
        void onSave({
          mode: "type_save",
          id: replacingSchedule ? undefined : t?.id,
          version: replacingSchedule ? undefined : t?.version,
          title: f.get("title"),
          instructions: f.get("instructions"),
          campusId: s.campusId,
          unitId: s.unitId,
          ownerRoleId: lockedSchedule ? t?.owner_role_id : f.get("owner"),
          reviewerRoleId: lockedSchedule ? t?.reviewer_role_id : f.get("reviewer"),
          audienceMode,
          audienceAssignmentIds: activeAudienceIds,
          cadence,
          intervalDays: Number(f.get("interval") || t?.interval_days || 14),
          startDate: f.get("start"),
          endDate: f.get("end"),
          dueDays: Number(f.get("dueDays")),
          dueTime: f.get("dueTime"),
          fields,
          note: f.get("note"),
        });
      }}
    >
      <h3 className="text-xl font-bold">
        {replacingSchedule ? "Revise report schedule" : t ? "Edit report type" : "Create report type"}
      </h3>
      {replacingSchedule && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Change any dropdown below. Saving creates a new schedule; the original remains paused or archived with its historical reports. Choose a new start date that avoids overlapping reporting periods.</p>}
      <p className="text-sm text-slate-600">
        Choose a scope, submitter role and reviewer role. Assign the report to everyone in that role or explicitly select the staff positions that need it. For a class-teacher report, select only the appointed class teachers. Reviewers must have an active assignment
        covering the submitter’s campus and section; nobody can review their own
        report.
      </p>
      <label className="block text-sm font-bold">
        Report name
        <input
          name="title"
          required
          minLength={3}
          maxLength={160}
          defaultValue={t?.title ?? ""}
          className={field}
          placeholder="e.g. Weekly sectional progress report"
        />
      </label>
      <label className="block text-sm font-bold">
        Instructions
        <textarea
          name="instructions"
          maxLength={6000}
          rows={3}
          defaultValue={t?.instructions ?? ""}
          className={field}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-bold">
          School / campus / section
          <select
            disabled={lockedSchedule}
            className={field}
            value={scope}
            onChange={(e) => {setScope(Number(e.target.value));setAudienceIds([]);}}
          >
            {workspace.scopes.map((s, i) => (
              <option key={i} value={i}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">
          Frequency
          <select
            disabled={lockedSchedule}
            className={field}
            value={cadence}
            onChange={(e) => setCadence(e.target.value)}
          >
            {frequencies.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">
          Submitter role
          <select
            name="owner"
            required
            value={ownerRole}
            onChange={e=>{setOwnerRole(e.target.value);setAudienceIds([]);}}
            className={field}
            disabled={lockedSchedule}
          >
            <option value="" disabled>
              Select role
            </option>
            {workspace.roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">
          Reviewer role
          <select
            name="reviewer"
            required
            defaultValue={t?.reviewer_role_id ?? ""}
            className={field}
            disabled={lockedSchedule}
          >
            <option value="" disabled>
              Select role
            </option>
            {workspace.roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">Who must submit this report?
          <select className={field} value={audienceMode} onChange={e=>setAudienceMode(e.target.value === "selected" ? "selected" : "all_role")}><option value="all_role">Everyone in the selected role</option><option value="selected">Only selected staff positions</option></select>
        </label>
        {audienceMode === "selected" && <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3 sm:col-span-2"><legend className="px-1 text-sm font-bold">Select the actual submitters</legend>
          <p className="text-xs text-slate-600">Selection changes hide unsubmitted obligations for removed staff; existing submitted reports remain in their private history. Save, then activate the schedule when ready.</p>
          {<RecordPagination items={eligibleRecipients} label="Eligible staff" renderItem={a=><label key={a.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={audienceIds.includes(a.id)} onChange={e=>setAudienceIds(ids=>e.target.checked?[...ids,a.id]:ids.filter(id=>id!==a.id))}/>{a.label}</label>} />}
          {!ownerRole && <p className="text-sm">Choose the submitter role first.</p>}
          {activeAudienceIds.length===0 && <p className="text-sm font-bold text-amber-800">Select at least one staff position to save.</p>}
        </fieldset>}
        <label className="block text-sm font-bold">
          Start date
          <input
            name="start"
            type="date"
            required
            readOnly={lockedSchedule}
            min={replacingSchedule ? today() : undefined}
            defaultValue={replacingSchedule ? today() : t?.start_date ?? today()}
            className={field}
          />
        </label>
        <label className="block text-sm font-bold">
          End date (optional)
          <input
            name="end"
            type="date"
            defaultValue={replacingSchedule ? "" : t?.end_date ?? ""}
            className={field}
          />
        </label>
        {cadence === "custom_days" && (
          <label className="block text-sm font-bold">
            Repeat every N days
            <input
              name="interval"
              type="number"
              min={1}
              max={365}
              readOnly={lockedSchedule}
              required
              defaultValue={t?.interval_days ?? 14}
              className={field}
            />
          </label>
        )}
        <label className="block text-sm font-bold">
          Deadline: days after period end
          <input
            name="dueDays"
            type="number"
            min={0}
            max={90}
            required
            defaultValue={t?.due_days ?? 1}
            className={field}
          />
        </label>
        <label className="block text-sm font-bold">
          Deadline time (Lagos)
          <input
            name="dueTime"
            type="time"
            required
            defaultValue={t?.due_time.slice(0, 5) ?? "17:00"}
            className={field}
          />
        </label>
      </div>
      <p className="rounded-xl bg-slate-50 p-3 text-sm">
        Daily includes weekends; weekly periods run for 7 days from the start
        date. Monthly, quarterly and yearly reports close at the calendar
        boundary. Termly reports use active or closed terms in Academic
        Delivery; define the school’s term dates first. For irregular dates, use
        a one-off report.
      </p>
      <div className="space-y-3">
        <h4 className="font-bold">Report fields</h4>
        <p className="text-sm text-slate-600">
          Use up to 30 questions. Prefer Yes/No or choices, with a short explanation only when needed. Numbers, dates and evidence links are also available. This saves links to documents, rather than
          uploading files.
        </p>
        <div className="flex flex-wrap gap-2">{quickReportTemplates.map(template => <button key={template.id} type="button" className={button}
          onClick={() => { if (window.confirm("Replace these form questions with the quick template? Existing report records keep their saved questions and answers.")) setFields(structuredClone(template.fields)); }}>Use {template.label.toLowerCase()}</button>)}</div>
        <p className="text-sm text-slate-600">Templates change future report requests. Review the questions before saving. Existing requests keep their original form.</p>
        {fields.map((f, i) => (
          <fieldset
            key={i}
            className="space-y-3 rounded-xl border bg-slate-50 p-3"
          >
            <legend className="px-1 text-sm font-bold">Field {i + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">
                Label
                <input
                  required
                  maxLength={160}
                  className={field}
                  value={f.label}
                  onChange={(e) => update(i, { label: e.target.value })}
                />
              </label>
              <label className="text-sm font-bold">
                Answer type
                <select
                  className={field}
                  value={f.type}
                  onChange={(e) =>
                    update(i, {
                      type: e.target.value as ReportField["type"],
                      ...(["select", "multiselect"].includes(e.target.value)
                        ? {
                            options: f.options?.length
                              ? f.options
                              : ["Option 1", "Option 2"],
                          }
                        : {}),
                    })
                  }
                >
                  {[
                    ["textarea", "Long answer"],
                    ["text", "Short answer"],
                    ["number", "Number"],
                    ["date", "Date"],
                    ["boolean", "Yes / No"],
                    ["select", "Choose one"],
                    ["multiselect", "Choose several (checkboxes)"],
                    ["url", "HTTPS document link"],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {["select", "multiselect"].includes(f.type) && (
              <label className="block text-sm font-bold">
                Choices (one per line)
                <textarea
                  className={field}
                  value={(f.options ?? []).join("\n")}
                  onChange={(e) =>
                    update(i, { options: e.target.value.split("\n") })
                  }
                />
              </label>
            )}
            <label className="block text-sm font-bold">When should this question appear?
              <select className={field} value={f.showWhen?.key ?? ""} onChange={e => {
                const parent = fields.find(p => p.key === e.target.value);
                update(i, {showWhen: parent ? {key: parent.key, value: parent.type === "boolean" ? true : parent.options?.[0] ?? ""} : undefined});
              }}><option value="">Always</option>{fields.slice(0,i).filter(p => ["select","multiselect","boolean"].includes(p.type)).map(p => <option key={p.key} value={p.key}>{p.label || "Earlier choice question"}</option>)}</select>
            </label>
            {f.showWhen && <label className="block text-sm font-bold">Show when the answer is
              <select className={field} value={String(f.showWhen.value)} onChange={e => update(i,{showWhen:{key:f.showWhen!.key,value:fields.find(p=>p.key===f.showWhen!.key)?.type === "boolean" ? e.target.value === "true" : e.target.value}})}>
                {(fields.find(p=>p.key===f.showWhen?.key)?.type === "boolean" ? ["true","false"] : fields.find(p=>p.key===f.showWhen?.key)?.options ?? []).map(v=><option key={v} value={v}>{v==="true"?"Yes":v==="false"?"No":v}</option>)}
              </select>
            </label>}
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={f.required}
                  onChange={(e) => update(i, { required: e.target.checked })}
                />
                Required
              </label>
              <button
                type="button"
                disabled={fields.length <= 1}
                className={button}
                onClick={() =>
                  setFields((old) => old.filter((_, x) => x !== i).map(item => item.showWhen?.key === f.key ? {...item, showWhen: undefined} : item))
                }
              >
                Remove field
              </button>
            </div>
          </fieldset>
        ))}
        <button
          className={button}
          type="button"
          disabled={fields.length >= 30}
          onClick={() =>
            setFields((old) => [
              ...old,
              {
                key: `field_${crypto.randomUUID().replaceAll("-", "")}`,
                label: "",
                type: "select",
                options: ["Done", "Partly done", "Not done", "Not applicable"],
                required: false,
              },
            ])
          }
        >
          Add field
        </button>
      </div>
      {t && (
        <label className="block text-sm font-bold">
          Why change this form? (required)
          <textarea
            name="note"
            required
            minLength={5}
            maxLength={3000}
            className={field}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button className={primary} disabled={busy || !workspace.scopes.length || (audienceMode === "selected" && activeAudienceIds.length === 0)}>
          {replacingSchedule ? "Create revised schedule" : "Save report type"}
        </button>
        <button className={button} type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
