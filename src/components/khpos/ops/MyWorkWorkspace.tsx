"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { AssessmentTimetable } from "./AssessmentTimetable";
import { SchoolPlan } from "./SchoolPlan";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";


import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FinanceTodayApprovals } from "@/components/khpos/finance/FinanceTodayApprovals";
import { TodayAttendanceCard } from "@/components/khpos/ops/TodayAttendanceCard";
import { SchoolQuickActions } from "@/components/khpos/ops/SchoolQuickActions";
import { SchoolHealthSummary } from "@/components/khpos/ops/SchoolHealthSummary";
import { AnnouncementsWorkspace } from "@/components/khpos/AnnouncementsWorkspace";
import { useRecordFocus } from "@/components/khpos/ops/useRecordFocus";
import { announceKhposActivityChanged } from "@/lib/khpos/ops/action-events";
import { needsOwnerWorkAction } from "@/lib/khpos/ops/attention-rules";
import { khposAgentAdviceForAttention } from "@/lib/khpos/agentic/plan";
import { focusKhposRecord, khposRecordAnchor } from "@/lib/khpos/ops/record-links";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  Loader2,
  Play,
  ShieldAlert,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { ProcessDocument } from "@/components/khpos/ops/ProcessDocument";
import { RecordQueueSearchControls, useRecordSearch } from "@/components/khpos/ops/RecordQueueSearch";
import { WorkRecordRequirementCard } from "@/components/khpos/ops/WorkRecordRequirementCard";
import type { KhposOpsLibrary } from "@/lib/khpos/ops/library";
import type { KhposAttentionSnapshot } from "@/lib/khpos/ops/attention";
import type {
  KhposOpsAvailableProcess,
  KhposOpsMyWork,
  KhposOpsWorkItem,
} from "@/lib/khpos/ops/work";

function formatDate(value: string | null) {
  if (!value) return "No fixed deadline";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusLabel(value: KhposOpsWorkItem["status"]) {
  return value.replaceAll("_", " ");
}

export function MyWorkWorkspace({
  organisationId,
}: {
  organisationId: string;
}) {
  const attentionUrl = `/api/khpos/ops/attention/${organisationId}?view=today`;
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [attentionLimit, setAttentionLimit] = useState(10);
  const [overdueCutoff, setOverdueCutoff] = useState(0);
  const [taskFilter, setTaskFilter] = useState<"all" | "overdue" | "blocked">("all");
  const [roleFilter, setRoleFilter] = useState("");
  const [work, setWork] = useState<KhposOpsMyWork | null>(null);
  const [error, setError] = useState(
    supabase ? "" : "KHP-OS sign-in is not configured.",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [library, setLibrary] = useState<{ organisationId: string; data: KhposOpsLibrary } | null>(null);
  const [processRequest, setProcessRequest] = useState<{ organisationId: string; codes: string[]; attempt: number } | null>(null);
  const [processError, setProcessError] = useState("");
  const requestedCodes = processRequest?.organisationId === organisationId ? processRequest.codes : [];
  const libraryLoaded = library?.organisationId === organisationId;
  const libraryAttempt = processRequest?.organisationId === organisationId ? processRequest.attempt : 0;
  const [attention, setAttention] = useState<KhposAttentionSnapshot | null>(null);
  const workSearch = useRecordSearch(
    work?.items ?? [],
    (item) => [item.title, item.description ?? "", item.roleTitle, item.campusName ?? "", item.unitName ?? "", item.processCode ?? "", item.status, item.priority].join(" "),
    (item) => item.title,
    (item) => item.dueAt,
    (item) => ({ critical: 1, high: 2, standard: 3, planned: 4 })[item.priority],
  );

  const setWorkQuery = workSearch.setQuery;

  useEffect(() => {
    const showAll = () => { setRoleFilter(""); setWorkQuery(""); };
    window.addEventListener("hashchange", showAll);
    return () => window.removeEventListener("hashchange", showAll);
  }, [setWorkQuery]);

  useEffect(() => {
    if (!roleFilter) focusKhposRecord(window.location.hash, document);
  }, [roleFilter]);

  async function accessToken() {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const controller = new AbortController();

    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        const token = data.session?.access_token;
        if (!token) {
          setError("Your session has ended. Sign in again to continue.");
          return;
        }
        const headers = { Authorization: `Bearer ${token}` };
        const workResponse = await fetch(`/api/khpos/ops/work/${organisationId}`, {
          headers, cache: "no-store", signal: controller.signal,
        });
        const workBody = (await workResponse.json()) as {
          ok?: boolean; work?: KhposOpsMyWork; error?: string;
        };
        if (!active) return;
        if (!workResponse.ok || !workBody.ok || !workBody.work) {
          setError(workBody.error ?? "Today could not be loaded.");
          return;
        }
        setWork(workBody.work);
        setError("");
      } catch {
        if (active) setError("Today could not be loaded. Check your connection and try again.");
      }
    })();

    return () => { active = false; controller.abort(); };
  }, [organisationId, supabase]);

  useEffect(() => {
    if (!supabase || !libraryAttempt || libraryLoaded) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (controller.signal.aborted) return;
        if (!token) { setProcessError("Your session has ended. Sign in again to view the process."); return; }
        const response = await fetch(`/api/khpos/ops/library/${organisationId}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        const body = (await response.json()) as { ok?: boolean; library?: KhposOpsLibrary; error?: string };
        if (controller.signal.aborted) return;
        if (response.ok && body.ok && body.library) {
          setLibrary({ organisationId, data: body.library });
        } else {
          setProcessError(body.error ?? "Operating processes could not be loaded.");
        }
      } catch {
        if (!controller.signal.aborted) setProcessError("Operating processes are temporarily unavailable.");
      }
    })();
    return () => controller.abort();
  }, [libraryAttempt, libraryLoaded, organisationId, supabase]);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    let lastRefresh = 0;
    const refresh = async () => {
      if (pending || document.visibilityState !== "visible" || Date.now() - lastRefresh < 60_000) return;
      lastRefresh = Date.now();
      pending = true;
      try {
        const session = await supabase?.auth.getSession();
        const token = session?.data.session?.access_token;
        if (!token || controller.signal.aborted) return;
        const response = await fetch(attentionUrl, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store", signal: controller.signal,
        });
        const body = await response.json();
        if (!controller.signal.aborted && response.ok && body.ok) setAttention(body.attention);
      } catch { /* Existing attention remains until the next refresh. */ }
      finally { pending = false; }
    };
    const resume = () => { void refresh(); };
    resume();
    const timer = window.setInterval(resume, 120000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", resume); document.removeEventListener("visibilitychange", resume); };
  }, [attentionUrl, supabase]);

  async function reloadAttention() {
    try {
      const token = await accessToken();
      if (!token) return;
      const response = await fetch(attentionUrl, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) return;
      const body = (await response.json()) as {
        ok?: boolean;
        attention?: KhposAttentionSnapshot;
      };
      if (body.ok && body.attention) setAttention(body.attention);
    } catch {
      // The next page refresh can recover an unavailable attention summary.
    }
  }

  async function startAvailableProcess(item: KhposOpsAvailableProcess) {
    const token = await accessToken();
    if (!token) {
      setError("Your session has ended. Sign in again to continue.");
      return;
    }

    const busyKey = [
      "process",
      item.processId,
      item.campusId ?? "school",
      item.unitId ?? "all",
    ].join(":");
    setBusyId(busyKey);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/khpos/ops/work/${organisationId}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "start_process",
          processId: item.processId,
          campusId: item.campusId,
          unitId: item.unitId,
        }),
      });

      const body = (await response.json()) as {
        ok?: boolean;
        work?: KhposOpsMyWork;
        error?: string;
      };

      if (!response.ok || !body.ok || !body.work) {
        setError(body.error ?? "The process could not be started.");
        return;
      }

      setWork(body.work);
      announceKhposActivityChanged(organisationId);
      void reloadAttention();
      setMessage(
        item.code +
          " has been started and added to your work queue.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The process could not be started.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function act(
    item: KhposOpsWorkItem,
    payload: Record<string, unknown>,
  ) {
    const token = await accessToken();
    if (!token) {
      setError("Your session has ended. Sign in again to continue.");
      return;
    }

    setBusyId(item.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/khpos/ops/work/${organisationId}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workItemId: item.id, ...payload }),
      });

      const body = (await response.json()) as {
        ok?: boolean;
        work?: KhposOpsMyWork;
        error?: string;
      };

      if (!response.ok || !body.ok || !body.work) {
        setError(body.error ?? "The work action could not be completed.");
        return;
      }

      setWork(body.work);
      announceKhposActivityChanged(organisationId);
      void reloadAttention();
    } catch {
      setError("The action could not be saved. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }

  useRecordFocus(!!work);

  if (!work && !error) {
    return <LoadingScreen />;
  }

  if (!work) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-white">
        <div className="max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
          <ClipboardCheck className="mx-auto size-9 text-amber-300" />
          <h1 className="mt-4 text-2xl font-black">Today is unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{error}</p>
          <Link
            href="/khpos"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-black text-slate-950"
          >
            <ArrowLeft className="size-4" />
            Return to KHP-OS entrance
          </Link>
        </div>
      </main>
    );
  }

  const roleTitles = [...new Set([...work.items.map((item) => item.roleTitle), ...work.availableProcesses.map((process) => process.ownerRoleTitle)])].sort();
  const searchTerms = workSearch.query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchesSearch = (content: string) => searchTerms.every((term) => content.toLocaleLowerCase().includes(term));
  const visibleItems = workSearch.visibleItems.filter((item) => !roleFilter || item.roleTitle === roleFilter);
  const sortBySelection = <T extends { title: string; priority?: string; dueAt?: string | null }>(items: T[]): T[] => {
    if (workSearch.sort === "original") return items;
    return items.sort((a, b) => {
      if (workSearch.sort === "name_asc") return a.title.localeCompare(b.title);
      if (workSearch.sort === "name_desc") return b.title.localeCompare(a.title);
      if (workSearch.sort === "priority") {
        const scores: Record<string, number> = { P0: 0, P1: 1, P2: 2, critical: 0, high: 1, standard: 2, planned: 3 };
        const score = (priority: string | undefined) => scores[priority ?? ""] ?? 99;
        return score(a.priority) - score(b.priority);
      }
      const left = Date.parse(a.dueAt ?? "");
      const right = Date.parse(b.dueAt ?? "");
      if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
      if (!Number.isFinite(right)) return -1;
      return (left - right) * (workSearch.sort === "date_asc" ? 1 : -1);
    });
  };
  const availableProcesses = sortBySelection(work.availableProcesses
    .filter((process) => (!roleFilter || process.ownerRoleTitle === roleFilter) &&
      matchesSearch([process.title, process.code, process.ownerRoleTitle, process.campusName ?? "", process.unitName ?? "", process.criticality].join(" ")))
    .map((process) => ({ ...process, priority: process.criticality })));
  const verificationItems = sortBySelection(work.verificationQueue
    .filter((item) => matchesSearch([item.title, item.roleTitle, item.processCode ?? "", item.campusName ?? "", item.status].join(" "))));
  const openItems = visibleItems.filter((item) => needsOwnerWorkAction(item.status));
  const shownTasks = openItems.filter(item => taskFilter === "all" || (taskFilter === "blocked"
    ? item.status === "blocked" : Boolean(item.dueAt && Date.parse(item.dueAt) < overdueCutoff)));
  const awaitingItems = visibleItems.filter((item) => item.status === "awaiting_verification");
  const completedItems = visibleItems.filter((item) => item.status === "completed");
  const otherActions = (attention?.items ?? []).filter(item => item.kind !== "work" && item.kind !== "verification");
  const processByCode = new Map(
    (libraryLoaded ? library.data.processes : []).map((process) => [process.code, process]),
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <ActionFeedback busy={Boolean(busyId)} error={error ?? ""} notice={message} onDismiss={() => { setError(""); setMessage(""); }} />
      <section className="khpos-hero bg-gradient-to-br from-slate-950 via-brand-950 to-brand-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-mint-300">School workspace</p>
          <h1 className="mt-2 max-w-5xl break-words text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {work.organisation.name}
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-brand-100 sm:text-base">
            Sign in, check your lessons and finish the work that needs your attention. Open other tasks using the quick actions below.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {([
              ["To do", "all", "today-tasks", openItems.length],
              ["Awaiting review", "all", "today-awaiting", awaitingItems.length],
              ["Overdue", "overdue", "today-tasks", work.summary.overdue],
              ["Blocked", "blocked", "today-tasks", work.summary.blocked],
              ["Completed", "all", "today-completed", work.summary.completed],
            ] as const).map(([label, filter, anchor, value]) => (
              <a key={label} href={`#${anchor}`}
                onClick={() => {
                  setTaskFilter(filter);
                  if (filter === "overdue") setOverdueCutoff(Date.now());
                  setRoleFilter("");
                  setWorkQuery("");
                  if (anchor === "today-completed") document.querySelector<HTMLDetailsElement>("#today-completed details")?.setAttribute("open", "");
                }}
                className="khpos-stat-card p-3 focus-visible:ring-2 focus-visible:ring-white">
                <p className="text-xs font-bold text-brand-100">{label}</p>
                <p className="mt-1 text-2xl font-black sm:text-3xl">{value}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <SchoolQuickActions organisationId={organisationId} reviewCount={verificationItems.length} />
        <FinanceTodayApprovals organisationId={organisationId} />
        <div id="today-attendance" className="scroll-mt-24"><TodayAttendanceCard organisationId={organisationId} /></div>
        <AssessmentTimetable school={organisationId} todayInvigilation />
        <SchoolPlan school={organisationId} todayOnly />
        <section id="today-reports" aria-label="School announcements and reports" className="scroll-mt-24 space-y-3">
          <AnnouncementsWorkspace organisationId={organisationId} compact />
          <Link href={`/khpos/${organisationId}/reports`} className="khpos-surface-card group flex min-h-24 items-center justify-between gap-3 p-5 text-slate-950 transition hover:border-brand-300 hover:shadow-md">
            <span><span className="block font-extrabold">My reports</span><span className="mt-1 block text-sm text-slate-600">Open reports due, drafts and submitted history.</span></span>
            <span aria-hidden="true" className="text-xl text-brand-700">→</span>
          </Link>
        </section>

        <SchoolHealthSummary organisationId={organisationId} />

        {attention && otherActions.length > 0 && (
          <section id="today-actions" aria-label="Items needing attention" className="scroll-mt-24 rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">
                  Action required
                </p>
                <h2 className="mt-2 text-2xl font-black">
                  Issues and decisions to follow up
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  See the actions waiting for you. Open an item to complete it or send it for review.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-black">
                <span className="rounded-full bg-red-50 px-3 py-1.5 text-red-800">
                  {otherActions.filter(item=>item.severity === "critical").length} critical
                </span>
                <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-900">
                  {otherActions.filter(item=>item.dueAt && Date.parse(item.dueAt) < Date.parse(attention.generatedAt)).length} overdue
                </span>
                <span className="rounded-full bg-brand-50 px-3 py-1.5 text-brand-800">
                  {otherActions.length} actions
                </span>
              </div>
            </div>

            <label className="mt-4 block text-sm font-bold">Show actions
              <select className="ml-2 rounded-lg border p-2" value={attentionLimit} onChange={event => setAttentionLimit(Number(event.target.value))}>
                {[10, 20, 50, 100].map(count => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
            <div className="mt-6 grid gap-3 lg:grid-cols-2">
              {otherActions.slice(0, attentionLimit).map((item) => (
                <Link
                  key={item.id}
                  onClick={() => setRoleFilter("")}
                  href={item.href}
                  className="group rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-brand-300 hover:bg-brand-50/40"
                >
                  <div className="flex items-start gap-3">
                    <span className={
                      "mt-1 size-2.5 shrink-0 rounded-full " +
                      (item.severity === "critical"
                        ? "bg-red-600"
                        : item.severity === "high"
                          ? "bg-amber-500"
                          : item.severity === "medium"
                            ? "bg-brand-600"
                            : "bg-slate-400")
                    } />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-black uppercase tracking-wide text-slate-500">
                        {item.kind.replaceAll("_", " ")}
                      </span>
                      <span className="mt-1 block font-black text-slate-950">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-sm leading-6 text-slate-600">
                        {item.detail}
                      </span>
                      <span className="mt-2 block text-sm leading-6 text-slate-700">
                        <span className="font-bold">Suggested next step: </span>{khposAgentAdviceForAttention(item).next}
                      </span>
                      <span className="mt-2 block text-xs font-black text-brand-700">
                        {item.actionLabel}
                      </span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}


        <RecordQueueSearchControls
          query={workSearch.query}
          setQuery={workSearch.setQuery}
          sort={workSearch.sort}
          setSort={workSearch.setSort}
          shown={visibleItems.length + availableProcesses.length + verificationItems.length}
          total={work.items.length + work.availableProcesses.length + work.verificationQueue.length}
          placeholder="Search tasks, school processes, positions or status"
          hasPriority
        />
        {roleTitles.length > 1 && <label className="block rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold">Show work for my position
          <select className="mt-2 block w-full rounded-xl border p-3" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="">All my work</option>{roleTitles.map((title) => <option key={title} value={title}>{title}</option>)}
          </select><span className="mt-2 block font-normal text-slate-600">You can still see reports waiting for your review below.</span>
        </label>}
        {roleFilter && !openItems.length && !awaitingItems.length && !completedItems.length && !workSearch.query.trim() && <p className="text-sm text-slate-600">No work has been assigned to this position yet.</p>}
        {workSearch.query.trim() && !visibleItems.length && !availableProcesses.length && !verificationItems.length && <p role="status" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">No items match your search. Clear the search or change position.</p>}
        {availableProcesses.length > 0 && (
          <details className="rounded-[30px] border border-brand-200 bg-white p-6 shadow-sm sm:p-8">
            <summary className="min-h-11 cursor-pointer text-base font-bold text-brand-800">Start a task when needed ({availableProcesses.length})</summary>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">
                  Available to start
                </p>
                <h2 className="mt-2 text-2xl font-black">
                  Tasks you can start
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                  These tasks belong to your current positions. Start a task when it is actually needed. KHP-OS will ask for the reports, checklists and evidence needed to complete it.
                </p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-black text-brand-800">
                {availableProcesses.length} available
              </span>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {<RecordPagination items={availableProcesses} label="Available processes" renderItem={(process) => {
                const busyKey = [
                  "process",
                  process.processId,
                  process.campusId ?? "school",
                  process.unitId ?? "all",
                ].join(":");
                const isBusy = busyId === busyKey;
                const scope = [
                  process.campusName,
                  process.unitName,
                ].filter(Boolean).join(" · ");

                return (
                  <article
                    key={busyKey}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white px-3 py-1 text-[11px] font-black text-brand-800">
                        {process.code}
                      </span>
                      <span className="rounded-full bg-white px-3 py-1 text-[11px] font-black text-slate-600">
                        {process.criticality}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-black">{process.title}</h3>
                    <p className="mt-1 text-xs font-bold text-slate-500">
                      {process.ownerRoleTitle}
                      {scope ? ` · ${scope}` : " · School-wide role"}
                    </p>

                    {process.triggerSummary && (
                      <p className="mt-4 text-sm leading-6 text-slate-600">
                        <span className="font-black text-slate-900">Start when: </span>
                        {process.triggerSummary}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-black">
                      {process.evidenceRequired && (
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">
                          Evidence required
                        </span>
                      )}
                      {process.verificationRequired && (
                        <span className="rounded-full bg-violet-50 px-3 py-1 text-violet-900">
                          Independent verification
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void startAvailableProcess(process)}
                      className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-700 px-5 py-2.5 text-sm font-black text-white disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Play className="size-4" />
                      )}
                      Start task
                    </button>
                  </article>
                );
              }} />}
            </div>
          </details>
        )}

        {verificationItems.length > 0 && (
          <section id="today-reviews" className="scroll-mt-24 space-y-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-700">
                Independent verification
              </p>
              <h2 className="mt-2 text-2xl font-black">
                Work waiting for your review
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Review the submitted checklist, reports/logs and evidence. Verify
                only what is supported; return anything that needs correction.
              </p>
            </div>

            {<RecordPagination preserveDrafts items={verificationItems} label="Verification queue" renderItem={(item) => {
              const reviewNote = reviewNotes[item.id] ?? "";
              const isBusy = busyId === item.id;

              return (
                <article
                  key={item.id}
                  id={khposRecordAnchor("verification", item.id)}
                  tabIndex={-1}
                  className="scroll-mt-24 target:ring-4 target:ring-brand-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 rounded-[28px] border border-amber-200 bg-white p-6 shadow-sm sm:p-7"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.processCode && (
                          <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-black text-brand-800">
                            {item.processCode}
                          </span>
                        )}
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-900">
                          Awaiting verification
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-black">{item.title}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Submitted by {item.roleTitle} · Reviewing as {item.reviewerRoleTitle}
                        {item.campusName ? ` · ${item.campusName}` : ""}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">
                      {formatDate(item.submittedForVerificationAt)}
                    </span>
                  </div>

                  {item.checklist && (
                    <details className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <summary className="cursor-pointer text-sm font-black">
                        Review checklist · {item.checklist.name}
                      </summary>
                      <div className="mt-3 space-y-2">
                        {item.checklist.items.map((check) => (
                          <div
                            key={check.id}
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                          >
                            <p className="font-bold">{check.label}</p>
                            <p className="mt-1 text-slate-600">
                              {check.response === null
                                ? "No response"
                                : typeof check.response === "boolean"
                                  ? check.response
                                    ? "Yes"
                                    : "No"
                                  : String(check.response)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  {item.recordRequirements.length > 0 && (
                    <div className="mt-5 space-y-3">
                      {item.recordRequirements.map((requirement) => (
                        <div
                          key={requirement.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                        >
                          <p className="text-sm font-black">{requirement.label}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {requirement.toolCode} · {requirement.records.length} submission(s)
                          </p>
                          <div className="mt-3 space-y-2">
                            {requirement.records
                              .filter((record) => record.status !== "returned")
                              .map((record) => (
                                <div
                                  key={record.id}
                                  className="rounded-xl bg-white p-3 text-sm"
                                >
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {Object.entries(record.payload).map(
                                      ([key, value]) => (
                                        <div key={key}>
                                          <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">
                                            {key.replace(/([a-z])([A-Z])/g, "$1 $2")}
                                          </p>
                                          <p className="mt-1 whitespace-pre-wrap text-slate-700">
                                            {String(value)}
                                          </p>
                                        </div>
                                      ),
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {item.evidenceRecords.length > 0 && (
                    <div className="mt-5 rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                        Supporting evidence
                      </p>
                      <div className="mt-3 space-y-2">
                        {item.evidenceRecords.map((evidence) => (
                          <div key={evidence.id} className="text-sm text-slate-700">
                            {evidence.note || evidence.externalUrl || evidence.storageReference}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="mt-5 block text-sm font-bold">
                    Verification note
                    <textarea
                      rows={3}
                      value={reviewNote}
                      onChange={(event) =>
                        setReviewNotes((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      placeholder="Optional when verifying; required when returning."
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                    />
                  </label>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void act(item, {
                          action: "verify",
                          note: reviewNote.trim() || undefined,
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-black text-white disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      Verify work
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || reviewNote.trim().length < 3}
                      onClick={() =>
                        void act(item, {
                          action: "return_verification",
                          note: reviewNote.trim(),
                        })
                      }
                      className="rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-black text-amber-900 disabled:opacity-50"
                    >
                      Return for correction
                    </button>
                  </div>
                </article>
              );
            }} />}
          </section>
        )}

        <div id="today-tasks" className="scroll-mt-24" />
        {openItems.length === 0 && verificationItems.length === 0 && !workSearch.query.trim() ? (
          <section className="rounded-[30px] border border-slate-200 bg-white p-8 text-center shadow-sm">
            <CheckCircle2 className="mx-auto size-10 text-mint-700" />
            <h2 className="mt-4 text-2xl font-black">Nothing needs your action right now.</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              New tasks appear here when they are assigned to your position, become due on a schedule or follow from a reported issue or approved decision.
            </p>
            <Link
              href={`/khpos/${organisationId}/team`}
              className="mt-5 inline-flex text-sm font-black text-brand-700"
            >
              Review Staff & roles →
            </Link>
          </section>
        ) : (
          <section className="space-y-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">
                Action queue
              </p>
              <h2 className="mt-2 text-2xl font-black">Your tasks</h2>
            </div>

            {taskFilter !== "all" && <p className="text-sm">Showing {taskFilter} tasks. <button type="button" className="font-bold underline" onClick={() => setTaskFilter("all")}>Show all tasks</button></p>}
            {shownTasks.length === 0 && <p className="text-sm text-slate-600">No tasks match this view.</p>}
            {<RecordPagination preserveDrafts items={shownTasks} label="Tasks" renderItem={(item) => {
              const note = notes[item.id] ?? "";
              const isBusy = busyId === item.id;
              const operatingProcess = item.processCode
                ? processByCode.get(item.processCode)
                : undefined;

              return (
                <article
                  key={item.id}
                  id={khposRecordAnchor("work", item.id)}
                  tabIndex={-1}
                  className="scroll-mt-24 target:ring-4 target:ring-brand-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.processCode && (
                          <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-black text-brand-800">
                            {item.processCode}
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-black capitalize text-slate-600">
                          {statusLabel(item.status)}
                        </span>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-black capitalize text-slate-600">
                          {item.priority}
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-black">{item.title}</h3>
                      {item.description && (
                        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                          {item.description}
                        </p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
                        <span>{item.roleTitle}</span>
                        {item.campusName && <span>{item.campusName}</span>}
                        {item.unitName && <span>{item.unitName}</span>}
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" />
                          {formatDate(item.dueAt)}
                        </span>
                      </div>
                    </div>

                    {item.status === "blocked" && (
                      <div className="max-w-sm rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <div className="flex gap-2 font-black">
                          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                          Blocked
                        </div>
                        <p className="mt-2 leading-6">{item.blockedReason}</p>
                      </div>
                    )}
                  </div>

                  {item.processCode && requestedCodes.includes(item.processCode) && operatingProcess && (
                    <section className="mt-6">
                      <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-brand-700">
                        Approved operating process
                      </p>
                      <ProcessDocument process={operatingProcess} compact defaultOpen />
                    </section>
                  )}

                  {item.processCode && (!requestedCodes.includes(item.processCode) || !operatingProcess) && (
                    <section className="mt-4 text-sm">
                      {!requestedCodes.includes(item.processCode) ? (
                        <button type="button" className="font-bold text-brand-700 underline" onClick={() => {
                          const code = item.processCode!;
                          setProcessRequest(previous => {
                            const current = previous?.organisationId === organisationId ? previous : null;
                            return { organisationId, codes: [...(current?.codes ?? []), code], attempt: current?.attempt ?? 1 };
                          });
                        }}>View approved operating process</button>
                      ) : libraryLoaded ? <p className="text-slate-600">No operating process is available for this task.</p>
                        : processError ? <><p role="alert">{processError}</p><button type="button" className="font-bold text-brand-700 underline" onClick={() => {
                          setProcessError("");
                          setProcessRequest(previous => previous ? { ...previous, attempt: previous.attempt + 1 } : previous);
                        }}>Retry loading process</button></>
                        : <p role="status" aria-live="polite" className="text-slate-600">Fetching approved operating process.</p>}
                    </section>
                  )}

                  {item.checklist && (
                    <section className="mt-6 rounded-3xl border border-slate-200 bg-slate-50 p-5">
                      <div className="flex items-center gap-3">
                        <ClipboardCheck className="size-5 text-brand-700" />
                        <div>
                          <p className="text-sm font-black">{item.checklist.name}</p>
                          <p className="text-xs text-slate-500">{item.checklist.code}</p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {item.checklist.items.map((check) => {
                          const answered = check.response !== null;
                          const booleanValue =
                            check.response === true
                              ? true
                              : check.response === false
                                ? false
                                : null;

                          return (
                            <div
                              key={check.id}
                              className="rounded-2xl border border-slate-200 bg-white p-4"
                            >
                              <div className="flex items-start gap-3">
                                {answered ? (
                                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint-700" />
                                ) : (
                                  <Circle className="mt-0.5 size-5 shrink-0 text-slate-300" />
                                )}
                                <div className="flex-1">
                                  <p className="text-sm font-bold text-slate-900">
                                    {check.label}
                                    {check.required && <span className="text-red-600"> *</span>}
                                  </p>
                                  {check.guidance && (
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                      {check.guidance}
                                    </p>
                                  )}

                                  {check.responseType === "boolean" ? (
                                    <div className="mt-3 flex gap-2">
                                      <button
                                        type="button"
                                        disabled={isBusy || item.status === "awaiting_verification"}
                                        onClick={() =>
                                          void act(item, {
                                            action: "checklist",
                                            templateItemId: check.id,
                                            response: true,
                                            note: check.note ?? undefined,
                                          })
                                        }
                                        className={`rounded-full px-4 py-2 text-xs font-black ${
                                          booleanValue === true
                                            ? "bg-mint-700 text-white"
                                            : "border border-slate-200 bg-white text-slate-700"
                                        }`}
                                      >
                                        Yes
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy || item.status === "awaiting_verification"}
                                        onClick={() =>
                                          void act(item, {
                                            action: "checklist",
                                            templateItemId: check.id,
                                            response: false,
                                            note: check.note ?? undefined,
                                          })
                                        }
                                        className={`rounded-full px-4 py-2 text-xs font-black ${
                                          booleanValue === false
                                            ? "bg-amber-600 text-white"
                                            : "border border-slate-200 bg-white text-slate-700"
                                        }`}
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : check.responseType === "choice" ? (
                                    <label className="mt-3 grid min-w-0 gap-1 text-sm font-semibold"><span>Choose response</span>
                                      <select value={check.response == null ? "" : JSON.stringify(check.response)} disabled={isBusy || item.status === "awaiting_verification"} onChange={event => {
                                        const option = check.options.find(value => JSON.stringify(value) === event.target.value);
                                        if (option === undefined) return;
                                        void act(item, { action: "checklist", templateItemId: check.id, response: option, note: check.note ?? undefined });
                                      }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                                        <option value="" disabled>Choose an answer</option>
                                        {check.options.map((option, index) => <option key={index} value={JSON.stringify(option)}>{String(option)}</option>)}
                                      </select>
                                    </label>
                                  ) : (
                                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Enter response</span><input
                                      key={String(check.response ?? "")}
                                      type={check.responseType === "number" ? "number" : "text"}
                                      defaultValue={typeof check.response === "string" || typeof check.response === "number" ? String(check.response) : ""}
                                      disabled={isBusy || item.status === "awaiting_verification"}
                                      onBlur={(event) => {
                                        const value = event.currentTarget.value.trim();
                                        if (!value) return;
                                        const response = check.responseType === "number" ? Number(value) : value;
                                        if (typeof response === "number" && !Number.isFinite(response)) return;
                                        if (response === check.response) return;
                                        void act(item, { action: "checklist", templateItemId: check.id, response, note: check.note ?? undefined });
                                      }}
                                      className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
                                      placeholder="Enter response"
                                    /></label>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {item.recordRequirements.length > 0 && (
                    <section className="mt-6 space-y-3">
                      <div>
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">
                          Reports & logs
                        </p>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          Complete the forms requested for this task. Your answers will be saved with the task for review.
                        </p>
                      </div>
                      {item.recordRequirements.map((requirement) => (
                        <WorkRecordRequirementCard
                          key={`${requirement.id}:${requirement.records
                            .map((record) => `${record.id}-${record.status}`)
                            .join("|")}`}
                          requirement={requirement}
                          enabled={item.status === "in_progress"}
                          busy={isBusy}
                          onSubmit={async (recordPayload, recordId) => {
                            await act(item, {
                              action: "record_submit",
                              requirementId: requirement.id,
                              recordId: recordId ?? undefined,
                              recordPayload,
                            });
                          }}
                        />
                      ))}
                    </section>
                  )}

                  <section className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                        Evidence / operating note
                      </p>
                      <span className="text-xs font-bold text-slate-500">
                        {item.evidenceCount} record{item.evidenceCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold text-inherit"><span>{item.evidenceRequired
                            ? "Add required evidence note"
                            : "Add a note or explain a blockage"}</span><input
                        value={note}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [item.id]: event.target.value,
                          }))
                        }
                        placeholder={
                          item.evidenceRequired
                            ? "Add required evidence note"
                            : "Add a note or explain a blockage"
                        }
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400"
                      /></label>
                      <button
                        type="button"
                        disabled={isBusy || !note.trim()}
                        onClick={() =>
                          void act(item, {
                            action: "evidence",
                            evidenceType: "note",
                            note: note.trim(),
                          }).then(() =>
                            setNotes((current) => ({ ...current, [item.id]: "" })),
                          )
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-black text-slate-700 disabled:opacity-50"
                      >
                        <FileCheck2 className="size-4" />
                        Add evidence
                      </button>
                    </div>
                    {item.evidenceRecords.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {item.evidenceRecords.map((evidence) => (
                          <div
                            key={evidence.id}
                            className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600"
                          >
                            {evidence.note || evidence.externalUrl || evidence.storageReference}
                            <span className="ml-2 font-bold capitalize">
                              · {evidence.verificationStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {(item.status === "pending" || item.status === "blocked") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void act(item, { action: "start" })}
                        className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-5 py-2.5 text-sm font-black text-white disabled:opacity-60"
                      >
                        {isBusy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                        {item.status === "blocked" ? "Resume" : "Start"}
                      </button>
                    )}
                    {item.status !== "awaiting_verification" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void act(item, {
                            action: "block",
                            note: note.trim(),
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-black text-amber-900 disabled:opacity-60"
                      >
                        <AlertTriangle className="size-4" />
                        Block
                      </button>
                    )}
                    {item.status !== "blocked" && item.status !== "awaiting_verification" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void act(item, { action: "complete" })}
                        className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-black text-white disabled:opacity-60"
                      >
                        <CheckCircle2 className="size-4" />
                        Complete
                      </button>
                    )}
                  </div>
                </article>
              );
            }} />}
          </section>
        )}

        <div id="today-awaiting" className="scroll-mt-24" />
        {awaitingItems.length === 0 && <p className="sr-only">No tasks awaiting review.</p>}
        {awaitingItems.length > 0 && (
          <section className="rounded-[28px] border border-blue-100 bg-blue-50/60 p-5 sm:p-6">
            <h2 className="text-lg font-black text-slate-900">
              Submitted — waiting for independent verification
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              These items are no longer in your action queue. Another authorised
              person must verify them. You will need to act only if a reviewer
              returns an item for correction.
            </p>
            <details className="mt-4 rounded-xl border border-blue-100 bg-white p-4">
              <summary className="cursor-pointer text-sm font-bold text-brand-800">
                View {awaitingItems.length} submitted item{awaitingItems.length === 1 ? "" : "s"}
              </summary>
              <ul className="mt-3 space-y-2">
                {<RecordPagination items={awaitingItems} list="list" label="Awaiting review" renderItem={(item) => (
                  <li key={item.id} className="rounded-lg border border-slate-100 p-3">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.roleTitle} · Awaiting review
                    </p>
                  </li>
                )} />}
              </ul>
            </details>
          </section>
        )}

        <div id="today-completed" className="scroll-mt-24">
        {completedItems.length > 0 && (
          <details className="rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-black text-slate-700">
              History · {completedItems.length} completed item{completedItems.length === 1 ? "" : "s"}
            </summary>
            <div className="mt-3 space-y-2">
              {<RecordPagination items={completedItems} label="Completed work" renderItem={(item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CheckCircle2 className="size-5 shrink-0 text-mint-700" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.processCode ?? "Operational work"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-500">
                    {formatDate(item.completedAt)}
                  </span>
                </div>
              )} />}
            </div>
          </details>
        )}
        </div>
      </div>
    </main>
  );
}
