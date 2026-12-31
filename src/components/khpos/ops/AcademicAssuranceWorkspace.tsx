"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { actionDestination } from "@/components/khpos/actionDestination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";
import { SectionJumpNav } from "./SectionJumpNav";

import { plainLabel } from "@/lib/khpos/plain-language";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpenCheck,
  ClipboardCheck,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type {
  KhposOpsAcademicAssuranceWorkspace,
  KhposOpsAcademicCloseout,
  KhposOpsAssessmentCycle,
  KhposOpsAssessmentPackage,
  KhposOpsIntegrityCase,
  KhposOpsReadinessItem,
  KhposOpsResultCorrection,
} from "@/lib/khpos/ops/academic-assurance";

function readable(value: string | null | undefined) { return plainLabel(value); }

function statusClass(status: string) {
  if (["approved", "verified", "closed", "ready"].includes(status))
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (
    ["submitted", "planned", "in_progress", "results_pending", "under_review"].includes(
      status,
    )
  )
    return "border-brand-200 bg-brand-50 text-brand-800";
  if (["changes_required", "critical", "high", "exception_accepted"].includes(status))
    return "border-amber-200 bg-amber-50 text-amber-900";
  if (["rejected", "withdrawn", "cancelled", "referred"].includes(status))
    return "border-slate-200 bg-slate-100 text-slate-600";
  return "border-violet-200 bg-violet-50 text-violet-800";
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(`${value}T00:00:00`),
  );
}

export function AcademicAssuranceWorkspace({
  organisationId,initialCloseTerm,
}: {
  organisationId: string;
  initialCloseTerm?: string;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [workspace, setWorkspace] =
    useState<KhposOpsAcademicAssuranceWorkspace | null>(null);
  const [error, setError] = useState(
    supabase ? "" : "KHP-OS sign-in is not configured.",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [myUserId, setMyUserId] = useState("");
  const [values, setValues] = useState<Record<string, string>>((): Record<string,string> => initialCloseTerm ? {"close-term":initialCloseTerm} : {});
  const [flags, setFlags] = useState<Record<string, boolean>>({});

  async function token() {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setError("Your session has ended. Sign in again to continue.");
        return;
      }

      const response = await fetch(
        `/api/khpos/ops/academic-assurance/${organisationId}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        academicAssurance?: KhposOpsAcademicAssuranceWorkspace;
        error?: string;
      };

      if (!active) return;
      if (!response.ok || !body.ok || !body.academicAssurance) {
        setError(body.error ?? "Academic Assurance could not be loaded.");
        return;
      }

      setWorkspace(body.academicAssurance);
      setMyUserId(data.session?.user.id ?? "");
      setError("");
    }).catch(() => {
      if (active) setError("Academic Assurance could not be loaded. Check your connection and try again.");
    });

    return () => {
      active = false;
    };
  }, [organisationId, supabase]);

  useEffect(() => {
    if (initialCloseTerm) window.scrollTo({top:0});
  },[initialCloseTerm,workspace?.canCoordinate,workspace?.terms]);

  async function submit(payload: Record<string, unknown>, busyKey: string) {
    const accessToken = await token();
    if (!accessToken) {
      setError("Your session has ended. Sign in again to continue.");
      return false;
    }

    setBusyId(busyKey);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/khpos/ops/academic-assurance/${organisationId}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        academicAssurance?: KhposOpsAcademicAssuranceWorkspace;
        error?: string;
      };

      if (!response.ok || !body.ok || !body.academicAssurance) {
        setError(body.error ?? "Academic Assurance operation could not be completed.");
        return false;
      }

      setWorkspace(body.academicAssurance);
      setNotice("Action completed.");
      return true;
    } catch {
      setError("Academic Assurance could not be saved. Check your connection and try again.");
      return false;
    } finally {
      setBusyId(null);
    }
  }
  function value(key: string) {
    return values[key] ?? "";
  }

  function setValue(key: string, next: string) {
    setValues((current) => ({ ...current, [key]: next }));
  }

  if (!workspace && !error) {
    return <LoadingScreen />;
  }

  if (!workspace) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm font-semibold text-rose-800">
          {error}
        </div>
      </main>
    );
  }

  const activeTerms = workspace.terms.filter((term) =>
    ["draft", "active"].includes(term.status) || workspace.termCloseoutStatuses?.some(status=>status.termId===term.id && status.academicReviewPending),
  );

  const focusedTerm = workspace.terms.find(term => term.id === initialCloseTerm);
  const focusedStatus = workspace.termCloseoutStatuses?.find(item => item.termId === focusedTerm?.id);
  if (initialCloseTerm) {
    const currentCloseout = workspace.closeouts.find(item => item.termId === initialCloseTerm && item.status !== "cancelled");
    const cycles = workspace.cycles.filter(item => item.termId === initialCloseTerm);
    const historicalInvigilation = focusedStatus?.historicalInvigilation ?? [];
    const missingInvigilation = historicalInvigilation.filter(item=>!item.reviewedAt);
    const blocked = focusedStatus ? [
      ...(missingInvigilation.length ? [`${missingInvigilation.length} historical invigilation checkout(s) need review.`] : []),
      ...(focusedStatus.cycleCount === 0 ? ["No governed assessment period is recorded."] : []),
      ...(focusedStatus.openCycles ? [`${focusedStatus.openCycles} assessment period(s) still open.`] : []),
      ...(focusedStatus.highIntegrity ? [`${focusedStatus.highIntegrity} high or critical integrity case(s) unresolved.`] : []),
      ...(focusedStatus.openCorrections ? [`${focusedStatus.openCorrections} result correction(s) unresolved.`] : []),
      ...(focusedStatus.unlinkedPriorityDebt ? [`${focusedStatus.unlinkedPriorityDebt} priority academic debt item(s) need escalation references.`] : []),
      ...((focusedStatus.openDebt || focusedStatus.openSupport) && !currentCloseout?.carryoverReference ? ["Open academic debt or learner support needs a carry-over reference."] : []),
    ] : [];
    return <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <ActionFeedback busy={Boolean(busyId)} error={error ?? ""} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      <Link href={`/khpos/${organisationId}/academic-delivery`} className="inline-flex items-center gap-2 text-sm font-bold text-brand-700"><ArrowLeft className="size-4"/>Teaching plans</Link>
      <header className="khpos-interface-card p-5">
        <h1 className="text-2xl font-black">Close school term</h1>
        {focusedTerm && <p className="mt-2 text-sm font-semibold">{focusedTerm.sessionLabel} · {focusedTerm.termName} · {focusedTerm.campusName ?? "Campus"} · {formatDate(focusedTerm.startDate)} to {formatDate(focusedTerm.endDate)}</p>}
      </header>
      {!focusedTerm || !focusedStatus ? <Empty text="A current School Guardian or Academic Inspector for this campus is required."/> : <>
        <section className="rounded-3xl border bg-white p-5 space-y-3">
          <h2 className="text-lg font-black">1. End school operations</h2>
          {focusedTerm.status === "closed" ? <p className="font-semibold text-emerald-800">School term ended. You can return to Teaching Plans to activate the next term when ready.</p> : <>
            <p className="text-sm text-slate-700">End the school calendar and prepare the next term. This does not approve results, complete assessment periods or certify academic review.</p>
            {focusedStatus.openClassSessions > 0 ? <p className="text-sm font-bold text-amber-900">{focusedStatus.openClassSessions} unfinished class session(s). <Link className="underline" href={`/khpos/${organisationId}/teaching-presence`}>Reconcile in Teaching Presence</Link> first.</p> : focusedStatus.openExamSessions > 0 ? <p className="text-sm font-bold text-amber-900">{focusedStatus.openExamSessions} unfinished exam or invigilation session(s). <Link className="underline" href={`/khpos/${organisationId}/teaching-presence?tab=exams`}>Reconcile in the exam timetable</Link> first.</p> :
            focusedStatus.canEnd ? <>
              <label className="flex items-start gap-3 text-sm font-semibold"><input type="checkbox" className="mt-1 size-5" checked={flags["confirm-end"] ?? false} onChange={event=>setFlags(previous=>({...previous,"confirm-end":event.target.checked}))}/>School activities for this term have finished. Any outstanding academic review will continue separately.{missingInvigilation.length>0 && ` I acknowledge ${missingInvigilation.length} missing historical invigilation checkout(s) will remain pending review.`}</label>
              {missingInvigilation.length>0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-bold">{missingInvigilation.length} old invigilation check-out(s) not recorded.</p><p className="mt-1">These paper schedules have ended. No checkout time will be invented; review remains pending.</p></div>}
              <button type="button" disabled={!flags["confirm-end"] || busyId!==null} className="min-h-11 rounded-xl bg-brand-700 px-4 py-3 text-sm font-black text-white disabled:opacity-50" onClick={()=>void submit({mode:"end_school_term",termId:focusedTerm.id,confirmed:true,acknowledgeMissingInvigilation:missingInvigilation.length>0 && flags["confirm-end"]===true},"end-school-term")}>End school term</button>
            </> : <p className="text-sm text-slate-600">A School Guardian can end the school term after its scheduled final day.</p>}
          </>}
        </section>
        <section id="assurance-closeout" tabIndex={-1} className="rounded-3xl border bg-white p-5 space-y-4">
          <h2 className="text-lg font-black">2. Academic review {currentCloseout?.status === "closed" ? "complete" : "pending"}</h2>
          <p className="text-sm text-slate-700">Review these separately. A different School Guardian must approve the close-out. Your school calendar does not need to wait for that review after the scheduled end date.</p>
          {blocked.length>0 && <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">{blocked.map(item=><li key={item}>{item}</li>)}</ul>}
          {historicalInvigilation.length>0 && <details className="rounded-xl border border-amber-200 p-3"><summary className="cursor-pointer text-sm font-bold">Historical invigilation checkouts ({missingInvigilation.length} pending)</summary><p className="mt-2 text-xs text-slate-700">Review what really happened. If the actual checkout cannot be verified, document why and record the exception. This never changes a recorded attendance time or approves an exam.</p>{historicalInvigilation.map(duty=><div key={duty.dutyId} className="mt-2 rounded-lg border p-3 text-sm"><p className="font-bold">{duty.title} · {formatDate(duty.examDay)}</p>{duty.reviewedAt ? <p className="mt-1 text-xs text-slate-700">Checkout unverified · {duty.reviewNote}</p> : <><label className="mt-2 block text-xs font-bold">Review note<textarea value={value(`invigilation-${duty.dutyId}`)} onChange={event=>setValue(`invigilation-${duty.dutyId}`,event.target.value)} className="mt-1 w-full rounded-md border p-2" rows={2}/></label><button type="button" disabled={!value(`invigilation-${duty.dutyId}`).trim()||busyId!==null} className="mt-2 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50" onClick={()=>void submit({mode:"review_historical_invigilation",termId:focusedTerm.id,dutyId:duty.dutyId,note:value(`invigilation-${duty.dutyId}`)},`invigilation-${duty.dutyId}`)}>Record checkout as unverified</button></>}</div>)}</details>}
          <div className="space-y-2">{cycles.map(cycle=><div key={cycle.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{cycle.title}</p><span className={`rounded-full border px-2 py-1 text-xs font-bold ${statusClass(cycle.status)}`}>{readable(cycle.status)}</span></div><p className="mt-1 text-xs text-slate-600">{formatDate(cycle.startsOn)} to {formatDate(cycle.endsOn)}{cycle.examTimetableCount ? ` · ${cycle.examTimetableCount} scheduled papers` : ""}</p>
            {cycle.canManage && ["draft","planned","ready"].includes(cycle.status) && <details className="mt-2"><summary className="cursor-pointer font-semibold text-sm text-brand-700">Cancel only if this period was not used</summary><label className="mt-2 block text-sm">Why was this period not used?<input className="mt-1 w-full rounded-lg border px-3 py-2" value={value(`cancel-${cycle.id}`)} onChange={event=>setValue(`cancel-${cycle.id}`,event.target.value)}/></label><button type="button" disabled={!value(`cancel-${cycle.id}`).trim() || busyId!==null} className="mt-2 rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-50" onClick={()=>void submit({mode:"cycle_action",cycleId:cycle.id,action:"cancel",note:value(`cancel-${cycle.id}`)},`cancel-${cycle.id}`)}>Cancel unused assessment period</button></details>}
            {["in_progress","results_pending"].includes(cycle.status) && <p className="mt-2 text-xs text-slate-600">Review actual examination and result records before completing this period. No automatic completion.</p>}
          </div>)}</div>
          <Link className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-bold text-brand-700" href={`/khpos/${organisationId}/academic-assurance#assurance-cycles`}>Review assessment periods</Link>
          <Link className="ml-2 inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-bold text-brand-700" href={`/khpos/${organisationId}/teaching-presence?tab=exams`}>Exam timetable</Link>
          {currentCloseout ? <CloseoutCard item={{...currentCloseout,canApprove:focusedStatus.canApprove && currentCloseout.preparedBy!==myUserId}} canEdit={currentCloseout.status==="draft" && currentCloseout.preparedBy===myUserId} canSubmit={blocked.length===0 && currentCloseout.preparedBy===myUserId} values={values} busyId={busyId} setValue={setValue} submit={submit}/> :
          (focusedTerm.status==="active" || focusedStatus.operationalEndAt) && <CloseoutCreatePanel initialOpen={false} workspace={{...workspace,terms:[focusedTerm]}} values={values} busyId={busyId} setValue={setValue} submit={submit}/>}
        </section>
      </>}
    </main>;
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8">
      <ActionFeedback busy={Boolean(busyId)} error={error ?? ""} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      <header className="khpos-interface-card space-y-2 p-5 sm:p-7">
        <Link
          href={`/khpos/${organisationId}/academic-delivery`}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="size-3.5" />
          Academic Delivery
        </Link>
        <p className="mt-4 text-[11px] font-black uppercase tracking-[0.18em] text-brand-600">
          School operations
        </p>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
              Assessments & exams
            </h1>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              Start with the existing exam timetable. Only use assessment periods for planning, paper review and follow-up where needed. End school operations separately from academic review.
            </p>
          </div>
          <Link href={`/khpos/${organisationId}/teaching-presence?tab=exams`}
            className="rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white">
            Open test and exam timetable
          </Link>
        </div>
      </header>

      {!workspace.executiveSummaryOnly && <section className="rounded-2xl border bg-white p-4 space-y-2">
        <h2 className="font-black">School term</h2>
        {workspace.terms.filter(term => workspace.termCloseoutStatuses?.some(status=>status.termId===term.id && (term.status==="active" || status.academicReviewPending))).map(term=><Link key={term.id} href={`/khpos/${organisationId}/academic-assurance?closeTerm=${term.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm font-semibold"><span>{term.termName} · {term.campusName ?? "Campus"}</span><span className="text-brand-700">{term.status==="closed" ? "Continue academic review" : "Close school term"}</span></Link>)}
      </section>}
      {!workspace.executiveSummaryOnly && <details className="rounded-xl border bg-white p-3"><summary className="cursor-pointer text-sm font-bold">How to use assessment periods</summary><ol className="list-decimal space-y-1 rounded-xl border bg-white py-3 pl-9 pr-4 text-sm text-slate-700">
        <li>Use the test and exam timetable to schedule papers. Existing scheduled exams count toward readiness for internal assessment periods.</li>
        <li>Only add a separate paper reference if needed for academic review. Avoid entering the timetable again.</li>
        <li>After real exams, review outstanding results and concerns. End the school calendar independently when the term has finished.</li>
      </ol></details>}

      {!workspace.executiveSummaryOnly && (
        <SectionJumpNav
          label="Assessment work areas"
          sections={[
            { id: "assurance-cycles", label: "Assessment periods" },
            { id: "assurance-integrity", label: "Academic integrity" },
            { id: "assurance-corrections", label: "Result corrections" },
            ...(workspace.canCoordinate ? [{ id: "assurance-closeout", label: "Term close-out" }] : []),
          ]}
        />
      )}

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ["Active cycles", workspace.summary.activeCycles],
          ["Papers awaiting review", workspace.summary.packagesAwaitingModeration],
          ["Open readiness checks", workspace.summary.unresolvedReadiness],
          ["Integrity open", workspace.summary.openIntegrityCases],
          ["Corrections open", workspace.summary.openResultCorrections],
          ["Close-outs in review", workspace.summary.closeoutsAwaitingApproval],
        ].map(([label, number]) => (
          <div
            key={String(label)}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
              {String(label)}
            </p>
            <p className="mt-2 text-2xl font-black text-slate-950">
              {String(number)}
            </p>
          </div>
        ))}
      </section>

      <details className="rounded-xl border bg-white p-3"><summary className="cursor-pointer text-sm font-bold">Academic assurance principles</summary><section className="mt-3 grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-black text-emerald-950">
                Assurance principle
              </p>
              <p className="mt-1 text-sm leading-6 text-emerald-900">
                {workspace.principle}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex gap-3">
            <BookOpenCheck className="mt-0.5 size-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-black text-amber-950">
                Technology boundary
              </p>
              <p className="mt-1 text-sm leading-6 text-amber-900">
                {workspace.technologyBoundary}
              </p>
            </div>
          </div>
        </div>
      </section></details>

      {workspace.executiveSummaryOnly ? (
        <section className="rounded-3xl border border-brand-200 bg-brand-50 p-6">
          <p className="text-sm font-black text-brand-950">
            Executive summary only
          </p>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-brand-900">
            Staff with the assigned academic roles manage assessments, exam concerns and result corrections. Other school leaders see summaries unless their role allows more detail.
          </p>
        </section>
      ) : (
        <>
          {workspace.canManage && activeTerms.length > 0 ? (
            <CreateCyclePanel
              workspace={workspace}
              values={values}
              flags={flags}
              busyId={busyId}
              setValue={setValue}
              setFlags={setFlags}
              submit={submit}
            />
          ) : null}

          <section id="assurance-cycles" className="scroll-mt-24 space-y-4">
            <SectionHeading
              eyebrow="Assessment periods"
              title="Plan the exam period and review papers"
            />
            {workspace.cycles.length === 0 ? (
              <Empty text="No assessment periods to show." />
            ) : (
              <RecordPagination preserveDrafts items={workspace.cycles.filter(cycle => !["closed","cancelled"].includes(cycle.status))} renderItem={(cycle) => (
                <CycleCard
                  key={cycle.id}
                  cycle={cycle}
                  workspace={workspace}
                  values={values}
                  flags={flags}
                  busyId={busyId}
                  setValue={setValue}
                  setFlags={setFlags}
                  submit={submit}
                />
              )} />
            )}
            {workspace.cycles.some(cycle=>["closed","cancelled"].includes(cycle.status)) && <details className="rounded-xl border bg-white p-3 space-y-3"><summary className="cursor-pointer text-sm font-bold">Completed and cancelled periods ({workspace.cycles.filter(cycle=>["closed","cancelled"].includes(cycle.status)).length})</summary>{<RecordPagination preserveDrafts items={workspace.cycles.filter(cycle=>["closed","cancelled"].includes(cycle.status))} renderItem={cycle=><CycleCard key={cycle.id} cycle={cycle} workspace={workspace} values={values} flags={flags} busyId={busyId} setValue={setValue} setFlags={setFlags} submit={submit}/>} />}</details>}
          </section>

          <section id="assurance-integrity" className="scroll-mt-24 space-y-4">
            <SectionHeading
              eyebrow="Academic integrity"
              title="Report and review exam incidents"
            />
            <IntegrityReportPanel
              workspace={workspace}
              values={values}
              busyId={busyId}
              setValue={setValue}
              submit={submit}
            />
            {workspace.integrityCases.length === 0 ? (
              <Empty text="No academic-integrity case is visible." />
            ) : (
              <RecordPagination preserveDrafts items={workspace.integrityCases} renderItem={(item) => (
                <IntegrityCard
                  key={item.id}
                  item={item}
                  workspace={workspace}
                  values={values}
                  busyId={busyId}
                  setValue={setValue}
                  submit={submit}
                />
              )} />
            )}
          </section>

          <section id="assurance-corrections" className="scroll-mt-24 space-y-4">
            <SectionHeading
              eyebrow="Result correction"
              title="Request and verify a result correction"
            />
            <CorrectionRequestPanel
              workspace={workspace}
              values={values}
              busyId={busyId}
              setValue={setValue}
              submit={submit}
            />
            {workspace.resultCorrections.length === 0 ? (
              <Empty text="No result-correction workflow is visible." />
            ) : (
              <RecordPagination preserveDrafts items={workspace.resultCorrections} renderItem={(item) => (
                <CorrectionCard
                  key={item.id}
                  item={item}
                  values={values}
                  busyId={busyId}
                  setValue={setValue}
                  submit={submit}
                />
              )} />
            )}
          </section>

          {workspace.canCoordinate ? (
            <section id="assurance-closeout" tabIndex={-1} className="scroll-mt-24 space-y-4">
              <SectionHeading
                eyebrow="Academic close-out"
                title="Review outstanding work before closing the term"
              />
              {initialCloseTerm && <p className="text-sm font-semibold"><Link href={`/khpos/${organisationId}/academic-delivery`} className="text-brand-700 underline">Return to Teaching Plans</Link></p>}
              <CloseoutCreatePanel
                initialOpen={Boolean(initialCloseTerm && workspace.terms.some(t=>t.id===initialCloseTerm&&t.status==="active") && !workspace.closeouts.some(item=>item.termId===initialCloseTerm&&item.status!=="cancelled"))}
                workspace={workspace}
                values={values}
                busyId={busyId}
                setValue={setValue}
                submit={submit}
              />
              {workspace.closeouts.length === 0 ? (
                <Empty text="No academic close-out has been prepared." />
              ) : (
                <RecordPagination preserveDrafts items={[...workspace.closeouts].sort((a,b)=>Number(b.termId===initialCloseTerm)-Number(a.termId===initialCloseTerm))} renderItem={(item) => (
                  <CloseoutCard
                    key={item.id}
                    item={item}
                    canEdit={item.status === "draft" && item.preparedBy === myUserId}
                    canSubmit={item.preparedBy === myUserId}
                    values={values}
                    busyId={busyId}
                    setValue={setValue}
                    submit={submit}
                  />
                )} />
              )}
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.16em] text-brand-600">
        {eyebrow}
      </p>
      <h2 className="mt-1 text-xl font-black text-slate-950">{title}</h2>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-semibold text-slate-500">
      {text}
    </div>
  );
}

function CreateCyclePanel({
  workspace,
  values,
  flags,
  busyId,
  setValue,
  setFlags,
  submit,
}: {
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  flags: Record<string, boolean>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  setFlags: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const terms = workspace.terms.filter(item => item.status === "draft" || item.status === "active" || workspace.termCloseoutStatuses?.some(status=>status.termId===item.id && status.academicReviewPending));
  const term = values["cycle-term"] || terms.find(item => item.status === "active")?.id || terms[0]?.id || "";
  const cycleType = values["cycle-type"] || "terminal";
  const defaultTitle = cycleType === "terminal" ? "End-of-term exams" : readable(cycleType);
  const start = values["cycle-start"];
  const end = values["cycle-end"];

  return (
    <details className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-black text-slate-950">
        Set up an exam cycle
      </summary>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-1 text-sm font-semibold">Assessment type
        <select
          value={values["cycle-type"] || "terminal"}
          onChange={(event) => setValue("cycle-type", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        >
          {[
            "continuous_assessment",
            "midterm",
            "terminal",
            "mock",
            "external_exam",
            "practical",
            "other",
          ].map((item) => (
            <option key={item} value={item}>
              {readable(item)}
            </option>
          ))}
        </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit xl:col-span-2"><span>Name for this period</span><input
          value={values["cycle-title"] || ""}
          onChange={(event) => setValue("cycle-title", event.target.value)}
          placeholder={defaultTitle}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm xl:col-span-2"
        /></label>
        <label className="grid gap-1 text-sm font-semibold">Start date
        <input
          type="date"
          value={values["cycle-start"] || ""}
          onChange={(event) => setValue("cycle-start", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        />
        </label>
        <label className="grid gap-1 text-sm font-semibold">End date
        <input
          type="date"
          value={values["cycle-end"] || ""}
          onChange={(event) => setValue("cycle-end", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        />
        </label>
      </div>
      <details className="mt-3 rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-bold">Term, campus and results options</summary>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Term
        <select
          value={term}
          onChange={(event) => setValue("cycle-term", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        >
          {workspace.terms
            .filter((item) => ["draft", "active"].includes(item.status))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.sessionLabel} · {item.termName}
              </option>
            ))}
        </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Results due (optional)
        <input
          type="date"
          value={values["cycle-results"] || ""}
          onChange={(event) => setValue("cycle-results", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>School system, CBT or exam reference</span><input
          value={values["cycle-external"] || ""}
          onChange={(event) => setValue("cycle-external", event.target.value)}
          placeholder="School system, CBT or exam reference"
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
        /></label>
      <label className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-600">
        <input
          type="checkbox"
          checked={flags["cycle-campus"] ?? true}
          onChange={(event) =>
            setFlags((current) => ({
              ...current,
              "cycle-campus": event.target.checked,
            }))
          }
        />
        Choose the campus for this term, if available
      </label>
        </div>
      </details>
      <button
        type="button"
        disabled={busyId === "create-cycle" || !term || !start || !end || end < start}
        onClick={() => {
          const selectedTerm = workspace.terms.find((item) => item.id === term);
          void submit(
            {
              mode: "create_cycle",
              termId: term,
              campusId:
                flags["cycle-campus"] === false
                  ? null
                  : selectedTerm?.campusId ?? null,
              title: values["cycle-title"]?.trim() || defaultTitle,
              cycleType: values["cycle-type"] || "terminal",
              startsOn: values["cycle-start"],
              endsOn: values["cycle-end"],
              resultsDueOn: values["cycle-results"] || null,
              externalSystem: "SIS/CBT",
              externalReference: values["cycle-external"] || null,
            },
            "create-cycle",
          );
        }}
        className="mt-4 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60"
      >
        Save exam cycle
      </button>
    </details>
  );
}

function CycleCard({
  cycle,
  workspace,
  values,
  flags,
  busyId,
  setValue,
  setFlags,
  submit,
}: {
  cycle: KhposOpsAssessmentCycle;
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  flags: Record<string, boolean>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  setFlags: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const cycleStreams = workspace.streams.filter(
    (stream) => stream.termId === cycle.termId,
  );
  const hasExamTimetable = (cycle.examTimetableCount ?? 0) > 0;
  const packageStreamKey = `pkg-stream-${cycle.id}`;
  const readyOwnerKey = `ready-owner-${cycle.id}`;
  const readyStreamKey = `ready-stream-${cycle.id}`;

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black text-slate-500">
              {cycle.reference}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
                cycle.status,
              )}`}
            >
              {readable(cycle.status)}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-black capitalize text-slate-700">
              {readable(cycle.cycleType)}
            </span>
          </div>
          <h3 className="mt-2 text-lg font-black text-slate-950">{cycle.title}</h3>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {formatDate(cycle.startsOn)} → {formatDate(cycle.endsOn)}
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          {hasExamTimetable && (
            <p className="font-semibold text-emerald-700">Exam timetable connected · {cycle.examTimetableCount} papers</p>
          )}
          {cycle.packages.length > 0 && <p>{cycle.packages.length} paper reference(s)</p>}
          <p>{cycle.readinessItems.length} readiness control(s)</p>
        </div>
      </div>

      {cycle.canManage ? (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {cycle.status === "draft" ? (
            <ActionButton
              label="Approve plan"
              busy={busyId === `cycle-plan-${cycle.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "cycle_action",
                    cycleId: cycle.id,
                    action: "approve_plan",
                  },
                  `cycle-plan-${cycle.id}`,
                )
              }
            />
          ) : null}
          {cycle.status === "planned" ? (
            <ActionButton
              label="Confirm ready"
              busy={busyId === `cycle-ready-${cycle.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "cycle_action",
                    cycleId: cycle.id,
                    action: "mark_ready",
                  },
                  `cycle-ready-${cycle.id}`,
                )
              }
            />
          ) : null}
          {cycle.status === "ready" ? (
            <ActionButton
              label="Start assessment period"
              busy={busyId === `cycle-start-${cycle.id}`}
              onClick={() =>
                void submit(
                  { mode: "cycle_action", cycleId: cycle.id, action: "start" },
                  `cycle-start-${cycle.id}`,
                )
              }
            />
          ) : null}
          {cycle.status === "in_progress" ? (
            <ActionButton
              label="Exams finished; review results"
              busy={busyId === `cycle-results-${cycle.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "cycle_action",
                    cycleId: cycle.id,
                    action: "results_pending",
                  },
                  `cycle-results-${cycle.id}`,
                )
              }
            />
          ) : null}
          {cycle.status === "results_pending" ? (
            <ActionButton
              label="Close assessment period"
              busy={busyId === `cycle-close-${cycle.id}`}
              onClick={() =>
                void submit(
                  { mode: "cycle_action", cycleId: cycle.id, action: "close" },
                  `cycle-close-${cycle.id}`,
                )
              }
            />
          ) : null}
        </div>
      ) : null}

      {["draft", "planned"].includes(cycle.status) && cycleStreams.length > 0 ? (
        <details className="mt-4 rounded-2xl border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-black">
            {hasExamTimetable ? "Add a question-paper reference (optional)" : "Add a question-paper reference"}
          </summary>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <select
              value={values[packageStreamKey] || cycleStreams[0]?.id || ""}
              onChange={(event) => setValue(packageStreamKey, event.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {cycleStreams.map((stream) => (
                <option key={stream.id} value={stream.id}>
                  {stream.classLabel} {stream.sectionLabel ?? ""} ·{" "}
                  {stream.subjectLabel}
                </option>
              ))}
            </select>
            <select
              value={values[`pkg-source-${cycle.id}`] || "KSI"}
              onChange={(event) =>
                setValue(`pkg-source-${cycle.id}`, event.target.value)
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {["KSI", "SIS", "CBT", "external", "manual"].map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </select>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Question-paper link or reference</span><input
              value={values[`pkg-ref-${cycle.id}`] || ""}
              onChange={(event) =>
                setValue(`pkg-ref-${cycle.id}`, event.target.value)
              }
              placeholder="Question-paper link or reference"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            /></label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Paper plan reference</span><input
              value={values[`pkg-blueprint-${cycle.id}`] || ""}
              onChange={(event) =>
                setValue(`pkg-blueprint-${cycle.id}`, event.target.value)
              }
              placeholder="Paper plan reference"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            /></label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={flags[`pkg-declare-${cycle.id}`] ?? false}
              onChange={(event) =>
                setFlags((current) => ({
                  ...current,
                  [`pkg-declare-${cycle.id}`]: event.target.checked,
                }))
              }
            />
            I confirm this package follows the approved assessment-integrity
            requirements.
          </label>
          <button
            type="button"
            className="mt-3 rounded-lg bg-slate-950 px-3 py-2 text-xs font-black text-white"
            onClick={() =>
              void submit(
                {
                  mode: "create_package",
                  cycleId: cycle.id,
                  streamId: values[packageStreamKey] || cycleStreams[0]?.id,
                  assessmentSource:
                    values[`pkg-source-${cycle.id}`] || "KSI",
                  sourceReference: values[`pkg-ref-${cycle.id}`],
                  blueprintReference: values[`pkg-blueprint-${cycle.id}`],
                  integrityDeclaration:
                    flags[`pkg-declare-${cycle.id}`] ?? false,
                },
                `pkg-create-${cycle.id}`,
              )
            }
          >
            Save paper for review
          </button>
        </details>
      ) : null}

      {cycle.packages.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">
            Question-paper review
          </p>
          {<RecordPagination preserveDrafts items={cycle.packages} renderItem={(pkg) => (
            <PackageRow
              key={pkg.id}
              pkg={pkg}
              canEdit={["draft", "changes_required"].includes(pkg.moderationState) && (cycle.canManage || cycleStreams.some((stream) => stream.id === pkg.streamId && stream.isTeacher))}
              busyId={busyId}
              values={values}
              setValue={setValue}
              submit={submit}
            />
          )} />}
        </div>
      ) : null}

      {cycle.canManage && ["draft", "planned"].includes(cycle.status) ? (
        <details className="mt-4 rounded-2xl border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-black">
            Add an exam readiness check
          </summary>
          <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            <select
              value={values[`ready-category-${cycle.id}`] || "timetable"}
              onChange={(event) =>
                setValue(`ready-category-${cycle.id}`, event.target.value)
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {[
                "candidate_list",
                "timetable",
                "venue",
                "invigilation",
                "paper_material",
                "practical",
                "cbt_device",
                "power",
                "security",
                "access",
                "accommodation",
                "communication",
                "external_registration",
                "other",
              ].map((category) => (
                <option key={category} value={category}>
                  {readable(category)}
                </option>
              ))}
            </select>
            <select
              value={values[readyOwnerKey] || workspace.assignments[0]?.id || ""}
              onChange={(event) => setValue(readyOwnerKey, event.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {workspace.assignments.map((assignment) => (
                <option key={assignment.id} value={assignment.id}>
                  {assignment.displayName} · {assignment.roleTitle}
                </option>
              ))}
            </select>
            <select
              value={values[readyStreamKey] || ""}
              onChange={(event) => setValue(readyStreamKey, event.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Whole cycle</option>
              {cycleStreams.map((stream) => (
                <option key={stream.id} value={stream.id}>
                  {stream.classLabel} · {stream.subjectLabel}
                </option>
              ))}
            </select>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Name of the readiness check</span><input
              value={values[`ready-title-${cycle.id}`] || ""}
              onChange={(event) =>
                setValue(`ready-title-${cycle.id}`, event.target.value)
              }
              placeholder="Name of the readiness check"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            /></label>
            <input
              type="date"
              value={values[`ready-date-${cycle.id}`] || ""}
              onChange={(event) =>
                setValue(`ready-date-${cycle.id}`, event.target.value)
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>What must be proven?</span><input
              value={values[`ready-desc-${cycle.id}`] || ""}
              onChange={(event) =>
                setValue(`ready-desc-${cycle.id}`, event.target.value)
              }
              placeholder="What must be proven?"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            /></label>
          </div>
          <button
            type="button"
            className="mt-3 rounded-lg bg-brand-700 px-3 py-2 text-xs font-black text-white"
            onClick={() =>
              void submit(
                {
                  mode: "create_readiness",
                  cycleId: cycle.id,
                  streamId: values[readyStreamKey] || null,
                  category:
                    values[`ready-category-${cycle.id}`] || "timetable",
                  title: values[`ready-title-${cycle.id}`],
                  description: values[`ready-desc-${cycle.id}`],
                  ownerAssignmentId:
                    values[readyOwnerKey] || workspace.assignments[0]?.id,
                  dueDate: values[`ready-date-${cycle.id}`],
                  mandatory: true,
                },
                `ready-create-${cycle.id}`,
              )
            }
          >
            Add readiness control
          </button>
        </details>
      ) : null}

      {cycle.readinessItems.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">
            Examination readiness
          </p>
          {<RecordPagination preserveDrafts items={cycle.readinessItems} renderItem={(item) => (
            <ReadinessRow
              key={item.id}
              item={item}
              coveredByTimetable={hasExamTimetable && item.category === "timetable"}
              busyId={busyId}
              values={values}
              setValue={setValue}
              submit={submit}
            />
          )} />}
        </div>
      ) : null}
    </article>
  );
}

function PackageRow({
  pkg,
  canEdit,
  busyId,
  values,
  setValue,
  submit,
}: {
  pkg: KhposOpsAssessmentPackage;
  canEdit: boolean;
  busyId: string | null;
  values: Record<string, string>;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = `pkg-note-${pkg.id}`;
  const [editing, setEditing] = useState(false);
  const [source, setSource] = useState(pkg.assessmentSource);
  const [reference, setReference] = useState(pkg.sourceReference);
  const [blueprint, setBlueprint] = useState(pkg.blueprintReference);
  const [declared, setDeclared] = useState(pkg.integrityDeclaration);
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-black text-slate-900">{pkg.reference}</p>
          <p className="mt-1 text-xs text-slate-600">
            {pkg.assessmentSource} · {pkg.sourceReference}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Blueprint: {pkg.blueprintReference}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
            pkg.moderationState,
          )}`}
        >
          {readable(pkg.moderationState)}
        </span>
      </div>
      {canEdit && <button type="button" disabled={busyId !== null} onClick={() => {
        setSource(pkg.assessmentSource); setReference(pkg.sourceReference);
        setBlueprint(pkg.blueprintReference); setDeclared(pkg.integrityDeclaration);
        setEditing((open) => !open);
      }} className="mt-3 rounded-lg border border-brand-300 bg-white px-3 py-2 text-xs font-black text-brand-700">
        {editing ? "Cancel editing" : "Edit assessment package"}
      </button>}
      {editing && canEdit && <div {...actionDestination} className="mt-3 space-y-2 rounded-xl border border-brand-200 bg-white p-3">
        <p className="text-xs font-black">Edit the paper details</p>
        <label className="block text-xs">Assessment source
          <select value={source} onChange={(event) => setSource(event.target.value)} className="mt-1 w-full rounded-lg border p-2">
            {["KSI","SIS","CBT","external","manual"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="block text-xs">Source reference
          <input value={reference} onChange={(event) => setReference(event.target.value)} className="mt-1 w-full rounded-lg border p-2" />
        </label>
        <label className="block text-xs">Blueprint / specification reference
          <input value={blueprint} onChange={(event) => setBlueprint(event.target.value)} className="mt-1 w-full rounded-lg border p-2" />
        </label>
        <label className="flex gap-2 text-xs">
          <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} />
          I confirm the assessment-integrity requirements
        </label>
        <button type="button" disabled={busyId !== null || !reference.trim() || !blueprint.trim()} onClick={() => void (async () => {
          const saved = await submit({ mode: "update_package", packageId: pkg.id,
            assessmentSource: source, sourceReference: reference,
            blueprintReference: blueprint, integrityDeclaration: declared }, `pkg-edit-${pkg.id}`);
          if (saved) setEditing(false);
        })()} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-black text-white disabled:opacity-50">Save package changes</button>
      </div>}
      <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Review note</span><textarea
        value={values[noteKey] || ""}
        onChange={(event) => setValue(noteKey, event.target.value)}
        placeholder="Review note"
        rows={2}
        className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
      /></label>
      <div className="mt-2 flex flex-wrap gap-2">
        {["draft", "changes_required"].includes(pkg.moderationState) ? (
          <MiniButton
            label="Send for review"
            busy={busyId === `pkg-submit-${pkg.id}`}
            onClick={() =>
              void submit(
                { mode: "package_action", packageId: pkg.id, action: "submit" },
                `pkg-submit-${pkg.id}`,
              )
            }
          />
        ) : null}
        {pkg.canModerate && pkg.moderationState === "submitted" ? (
          <>
            <MiniButton
              label="Approve paper"
              busy={busyId === `pkg-approve-${pkg.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "package_action",
                    packageId: pkg.id,
                    action: "approve",
                    note: values[noteKey] || null,
                  },
                  `pkg-approve-${pkg.id}`,
                )
              }
            />
            <MiniButton
              label="Request changes"
              busy={busyId === `pkg-changes-${pkg.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "package_action",
                    packageId: pkg.id,
                    action: "request_changes",
                    note: values[noteKey],
                  },
                  `pkg-changes-${pkg.id}`,
                )
              }
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function ReadinessRow({
  item,
  coveredByTimetable,
  busyId,
  values,
  setValue,
  submit,
}: {
  item: KhposOpsReadinessItem;
  coveredByTimetable: boolean;
  busyId: string | null;
  values: Record<string, string>;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = `ready-note-${item.id}`;
  const refKey = `ready-ref-${item.id}`;
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-black text-slate-900">{item.title}</p>
          <p className="mt-1 text-xs text-slate-600">{item.description}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {readable(item.category)} · due {formatDate(item.dueDate)}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
            item.status,
          )}`}
        >
          {coveredByTimetable && item.status === "pending" ? "Covered by timetable" : readable(item.status)}
        </span>
      </div>

      {(item.isOwner || item.canVerify) &&
      !["verified", "exception_accepted"].includes(item.status) ? (
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Completion / review note</span><input
            value={values[noteKey] || ""}
            onChange={(event) => setValue(noteKey, event.target.value)}
            placeholder="Completion / review note"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          /></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Evidence / authority reference</span><input
            value={values[refKey] || ""}
            onChange={(event) => setValue(refKey, event.target.value)}
            placeholder="Evidence / authority reference"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          /></label>
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-2">
        {item.isOwner && ["pending", "in_progress"].includes(item.status) ? (
          <MiniButton
            label="Submit evidence"
            busy={busyId === `ready-submit-${item.id}`}
            onClick={() =>
              void submit(
                {
                  mode: "readiness_action",
                  itemId: item.id,
                  action: "submit_evidence",
                  note: values[noteKey],
                  evidenceReference: values[refKey],
                },
                `ready-submit-${item.id}`,
              )
            }
          />
        ) : null}
        {item.canVerify && item.status === "evidence_submitted" ? (
          <MiniButton
            label="Verify"
            busy={busyId === `ready-verify-${item.id}`}
            onClick={() =>
              void submit(
                {
                  mode: "readiness_action",
                  itemId: item.id,
                  action: "verify",
                },
                `ready-verify-${item.id}`,
              )
            }
          />
        ) : null}
      </div>
    </div>
  );
}

function IntegrityReportPanel({
  workspace,
  values,
  busyId,
  setValue,
  submit,
}: {
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const termId =
    values["int-term"] ||
    workspace.terms.find((term) => term.status === "active")?.id ||
    "";
  const cycleOptions = workspace.cycles.filter((cycle) => cycle.termId === termId);
  const subjectType = values["int-subject-type"] || "process";

  return (
    <details className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-black">
        Report academic-integrity concern
      </summary>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <select
          value={termId}
          onChange={(event) => setValue("int-term", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {workspace.terms.map((term) => (
            <option key={term.id} value={term.id}>
              {term.sessionLabel} · {term.termName}
            </option>
          ))}
        </select>
        <select
          value={values["int-cycle"] || ""}
          onChange={(event) => setValue("int-cycle", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="">No cycle</option>
          {cycleOptions.map((cycle) => (
            <option key={cycle.id} value={cycle.id}>
              {cycle.title}
            </option>
          ))}
        </select>
        <select
          value={subjectType}
          onChange={(event) => setValue("int-subject-type", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {["process", "system", "learner", "staff"].map((item) => (
            <option key={item} value={item}>
              {readable(item)}
            </option>
          ))}
        </select>
        {subjectType === "learner" ? (
          <select
            value={values["int-learner"] || ""}
            onChange={(event) => setValue("int-learner", event.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Choose learner</option>
            {workspace.learners.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayName}
              </option>
            ))}
          </select>
        ) : subjectType === "staff" ? (
          <select
            value={values["int-staff"] || ""}
            onChange={(event) => setValue("int-staff", event.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Choose staff</option>
            {workspace.staff.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayName} · {item.roleTitle}
              </option>
            ))}
          </select>
        ) : (
          <div />
        )}
        <select
          value={values["int-type"] || "administrative_irregularity"}
          onChange={(event) => setValue("int-type", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {[
            "cheating",
            "plagiarism",
            "collusion",
            "unauthorised_aid",
            "impersonation",
            "paper_leakage",
            "mark_tampering",
            "result_manipulation",
            "administrative_irregularity",
            "other",
          ].map((item) => (
            <option key={item} value={item}>
              {readable(item)}
            </option>
          ))}
        </select>
        <select
          value={values["int-severity"] || "standard"}
          onChange={(event) => setValue("int-severity", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="standard">Standard</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Source/evidence reference</span><input
          value={values["int-source"] || ""}
          onChange={(event) => setValue("int-source", event.target.value)}
          placeholder="Source/evidence reference"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        /></label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit xl:col-span-4"><span>Specific allegation/incident summary — allegation is not a finding.</span><textarea
          value={values["int-summary"] || ""}
          onChange={(event) => setValue("int-summary", event.target.value)}
          placeholder="Specific allegation/incident summary — allegation is not a finding."
          rows={2}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs xl:col-span-4"
        /></label>
      </div>
      <button
        type="button"
        disabled={busyId === "report-integrity"}
        onClick={() =>
          void submit(
            {
              mode: "report_integrity",
              termId,
              cycleId: values["int-cycle"] || null,
              streamId: null,
              subjectType,
              learnerId:
                subjectType === "learner" ? values["int-learner"] : null,
              subjectStaffId:
                subjectType === "staff" ? values["int-staff"] : null,
              incidentType:
                values["int-type"] || "administrative_irregularity",
              severity: values["int-severity"] || "standard",
              incidentSummary: values["int-summary"],
              sourceReference: values["int-source"] || null,
            },
            "report-integrity",
          )
        }
        className="mt-3 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60"
      >
        Report concern
      </button>
    </details>
  );
}

function IntegrityCard({
  item,
  workspace,
  values,
  busyId,
  setValue,
  submit,
}: {
  item: KhposOpsIntegrityCase;
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = `int-note-${item.id}`;
  const refKey = `int-ref-${item.id}`;
  const outcomeKey = `int-outcome-${item.id}`;
  const actionKey = `int-action-${item.id}`;

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap gap-2">
            <span className="text-xs font-black text-slate-500">{item.reference}</span>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
                item.status,
              )}`}
            >
              {readable(item.status)}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
                item.severity,
              )}`}
            >
              {item.severity}
            </span>
          </div>
          <h3 className="mt-2 text-lg font-black text-slate-950">
            {readable(item.incidentType)}
          </h3>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
            {item.incidentSummary}
          </p>
          {item.learnerName ? (
            <p className="mt-2 text-xs font-bold text-slate-500">
              Learner: {item.learnerName}
            </p>
          ) : null}
          {item.subjectStaffName ? (
            <p className="mt-2 text-xs font-bold text-slate-500">
              Staff: {item.subjectStaffName}
            </p>
          ) : null}
        </div>
      </div>

      {item.representationNote ? (
        <div className="mt-4 rounded-2xl bg-brand-50 p-4">
          <p className="text-xs font-black uppercase tracking-[0.12em] text-brand-700">
            Subject representation
          </p>
          <p className="mt-2 text-sm leading-6 text-brand-950">
            {item.representationNote}
          </p>
        </div>
      ) : null}

      {item.evidence.length > 0 ? (
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {item.evidence.map((evidence) => (
            <div key={evidence.id} className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-black">{evidence.title}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {evidence.note}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {!["decision_recorded", "referred", "closed"].includes(item.status) ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 p-3">
            <p className="text-xs font-black">Add evidence</p>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Evidence title</span><input
              value={values[`evidence-title-${item.id}`] || ""}
              onChange={(event) =>
                setValue(`evidence-title-${item.id}`, event.target.value)
              }
              placeholder="Evidence title"
              className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            /></label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>What does it establish?</span><textarea
              value={values[`evidence-note-${item.id}`] || ""}
              onChange={(event) =>
                setValue(`evidence-note-${item.id}`, event.target.value)
              }
              placeholder="What does it establish?"
              rows={2}
              className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            /></label>
            <MiniButton
              label="Add evidence"
              busy={busyId === `int-evidence-${item.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "integrity_evidence",
                    caseId: item.id,
                    evidenceType: "system_record",
                    title: values[`evidence-title-${item.id}`],
                    note: values[`evidence-note-${item.id}`],
                    evidenceReference: values[refKey] || null,
                  },
                  `int-evidence-${item.id}`,
                )
              }
            />
          </div>

          {["learner", "staff"].includes(item.subjectType) &&
          !item.representationRecordedAt &&
          workspace.canCoordinate &&
          !item.isReporter ? (
            <div className="rounded-2xl border border-slate-200 p-3">
              <p className="text-xs font-black">Record subject explanation</p>
              <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Their explanation, or documented decline/inability to respond</span><textarea
                value={values[`representation-${item.id}`] || ""}
                onChange={(event) =>
                  setValue(`representation-${item.id}`, event.target.value)
                }
                placeholder="Their explanation, or documented decline/inability to respond"
                rows={3}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              /></label>
              <MiniButton
                label="Record representation"
                busy={busyId === `int-representation-${item.id}`}
                onClick={() =>
                  void submit(
                    {
                      mode: "integrity_representation",
                      caseId: item.id,
                      representationNote:
                        values[`representation-${item.id}`],
                      representationReference: values[refKey] || null,
                    },
                    `int-representation-${item.id}`,
                  )
                }
              />
            </div>
          ) : null}

          {item.canDecide ? (
            <div className="rounded-2xl border border-slate-200 p-3">
              <p className="text-xs font-black">Reasoned academic decision</p>
              <select
                value={values[outcomeKey] || "inconclusive"}
                onChange={(event) => setValue(outcomeKey, event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {[
                  "no_breach",
                  "substantiated",
                  "inconclusive",
                  "referred_other_process",
                ].map((value) => (
                  <option key={value} value={value}>
                    {readable(value)}
                  </option>
                ))}
              </select>
              <select
                value={values[actionKey] || "no_change"}
                onChange={(event) => setValue(actionKey, event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {[
                  "no_change",
                  "hold_result_pending_process",
                  "invalidate_component",
                  "reassessment_required",
                  "correction_required",
                  "release_result",
                  "other",
                ].map((value) => (
                  <option key={value} value={value}>
                    {readable(value)}
                  </option>
                ))}
              </select>
              <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Reason for the decision</span><textarea
                value={values[noteKey] || ""}
                onChange={(event) => setValue(noteKey, event.target.value)}
                placeholder="Reason for the decision"
                rows={2}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              /></label>
              <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Conduct or external case reference, if required</span><input
                value={values[refKey] || ""}
                onChange={(event) => setValue(refKey, event.target.value)}
                placeholder="Conduct or external case reference, if required"
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              /></label>
              <MiniButton
                label="Record decision"
                busy={busyId === `int-decision-${item.id}`}
                onClick={() =>
                  void submit(
                    {
                      mode: "integrity_decision",
                      caseId: item.id,
                      outcome: values[outcomeKey] || "inconclusive",
                      academicAction: values[actionKey] || "no_change",
                      decisionNote: values[noteKey],
                      relatedProcessReference: values[refKey] || null,
                    },
                    `int-decision-${item.id}`,
                  )
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {item.canDecide && ["decision_recorded", "referred"].includes(item.status) ? (
        <button
          type="button"
          onClick={() =>
            void submit(
              { mode: "integrity_action", caseId: item.id, action: "close" },
              `int-close-${item.id}`,
            )
          }
          className="mt-4 rounded-xl bg-slate-950 px-4 py-2 text-xs font-black text-white"
        >
          Close approved case
        </button>
      ) : null}
    </article>
  );
}

function CorrectionRequestPanel({
  workspace,
  values,
  busyId,
  setValue,
  submit,
}: {
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const cycleId = values["corr-cycle"] || workspace.cycles[0]?.id || "";
  const cycle = workspace.cycles.find((item) => item.id === cycleId);
  const streamOptions = workspace.streams.filter(
    (stream) => stream.termId === cycle?.termId,
  );

  return (
    <details className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-black">
        Request official result correction
      </summary>
      <p className="mt-2 text-xs leading-5 text-slate-500">
        Enter only the external SIS/CBT result reference and reason. Do not copy
        the original/revised mark into KHP-OS.
      </p>
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        <select
          value={cycleId}
          onChange={(event) => setValue("corr-cycle", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {workspace.cycles.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        <select
          value={values["corr-stream"] || streamOptions[0]?.id || ""}
          onChange={(event) => setValue("corr-stream", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {streamOptions.map((stream) => (
            <option key={stream.id} value={stream.id}>
              {stream.classLabel} · {stream.subjectLabel}
            </option>
          ))}
        </select>
        <select
          value={values["corr-type"] || "clerical"}
          onChange={(event) => setValue("corr-type", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          {[
            "clerical",
            "transcription",
            "moderation_calculation",
            "identity_mapping",
            "integrity_outcome",
            "other",
          ].map((item) => (
            <option key={item} value={item}>
              {readable(item)}
            </option>
          ))}
        </select>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>SIS/CBT result reference</span><input
          value={values["corr-external"] || ""}
          onChange={(event) => setValue("corr-external", event.target.value)}
          placeholder="SIS/CBT result reference"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        /></label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit md:col-span-2 xl:col-span-4"><span>Why is correction required?</span><textarea
          value={values["corr-note"] || ""}
          onChange={(event) => setValue("corr-note", event.target.value)}
          placeholder="Why is correction required?"
          rows={2}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs md:col-span-2 xl:col-span-4"
        /></label>
      </div>
      <button
        type="button"
        disabled={busyId === "request-correction"}
        onClick={() =>
          void submit(
            {
              mode: "request_correction",
              cycleId,
              streamId: values["corr-stream"] || streamOptions[0]?.id,
              learnerId: null,
              integrityCaseId: null,
              externalResultReference: values["corr-external"],
              correctionType: values["corr-type"] || "clerical",
              requestNote: values["corr-note"],
            },
            "request-correction",
          )
        }
        className="mt-3 rounded-xl bg-slate-950 px-4 py-2 text-xs font-black text-white disabled:opacity-60"
      >
        Request correction
      </button>
    </details>
  );
}

function CorrectionCard({
  item,
  values,
  busyId,
  setValue,
  submit,
}: {
  item: KhposOpsResultCorrection;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = `corr-note-${item.id}`;
  const refKey = `corr-ref-${item.id}`;
  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black text-slate-500">{item.reference}</p>
          <h3 className="mt-1 text-lg font-black text-slate-950">
            {readable(item.correctionType)}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">{item.requestNote}</p>
          <p className="mt-1 text-xs text-slate-500">
            External result: {item.externalResultReference}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
            item.status,
          )}`}
        >
          {readable(item.status)}
        </span>
      </div>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Decision / implementation note</span><input
          value={values[noteKey] || ""}
          onChange={(event) => setValue(noteKey, event.target.value)}
          placeholder="Decision / implementation note"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
        /></label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>SIS/CBT implementation reference</span><input
          value={values[refKey] || ""}
          onChange={(event) => setValue(refKey, event.target.value)}
          placeholder="SIS/CBT implementation reference"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
        /></label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {item.canReview && item.status === "requested" ? (
          <>
            <MiniButton
              label="Approve"
              busy={busyId === `corr-approve-${item.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "correction_action",
                    correctionId: item.id,
                    action: "approve",
                    note: values[noteKey],
                  },
                  `corr-approve-${item.id}`,
                )
              }
            />
            <MiniButton
              label="Reject"
              busy={busyId === `corr-reject-${item.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "correction_action",
                    correctionId: item.id,
                    action: "reject",
                    note: values[noteKey],
                  },
                  `corr-reject-${item.id}`,
                )
              }
            />
          </>
        ) : null}
        {item.status === "approved" ? (
          <MiniButton
            label="Record external implementation"
            busy={busyId === `corr-implement-${item.id}`}
            onClick={() =>
              void submit(
                {
                  mode: "correction_action",
                  correctionId: item.id,
                  action: "implement",
                  note: values[noteKey],
                  reference: values[refKey],
                },
                `corr-implement-${item.id}`,
              )
            }
          />
        ) : null}
        {item.canVerify && item.status === "implemented" ? (
          <MiniButton
            label="Independently verify"
            busy={busyId === `corr-verify-${item.id}`}
            onClick={() =>
              void submit(
                {
                  mode: "correction_action",
                  correctionId: item.id,
                  action: "verify",
                },
                `corr-verify-${item.id}`,
              )
            }
          />
        ) : null}
      </div>
    </article>
  );
}

function CloseoutCreatePanel({
  initialOpen,workspace,
  values,
  busyId,
  setValue,
  submit,
}: {
  initialOpen?: boolean;
  workspace: KhposOpsAcademicAssuranceWorkspace;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const eligible = (term: KhposOpsAcademicAssuranceWorkspace["terms"][number]) => workspace.termCloseoutStatuses?.some(status=>status.termId===term.id && status.canPrepare && (term.status==="active" || (term.status==="closed" && status.academicReviewPending)));
  const termId = workspace.terms.some(t=>t.id===values["close-term"]&&eligible(t)) ? values["close-term"] : "";
  return (
    <details open={initialOpen || undefined} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <summary className="cursor-pointer text-sm font-black">
        Prepare academic term close-out
      </summary>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        <select
          value={termId}
          onChange={(event) => setValue("close-term", event.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="">Choose the exact term to close</option>
          {workspace.terms
            .filter(eligible)
            .map((term) => (
              <option key={term.id} value={term.id}>
                {term.sessionLabel} · {term.termName} · {term.campusName ?? (term.campusId ? "Campus " + term.campusId.slice(0,8) : "Organisation-wide")} · {term.startDate} to {term.endDate}
              </option>
            ))}
        </select>
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Close-out evidence reference</span><input
          value={values["close-evidence"] || ""}
          onChange={(event) => setValue("close-evidence", event.target.value)}
          placeholder="Close-out evidence reference"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        /></label>
        {[
          ["close-curriculum", "Curriculum delivery summary"],
          ["close-assessment", "Assessment/exam summary"],
          ["close-support", "Learner-support summary"],
          ["close-integrity", "Integrity/correction summary"],
          ["close-lessons", "Institutional learning / lessons"],
          ["close-external", "External-exam summary (optional)"],
        ].map(([key, placeholder]) => (
          <label key={key} className="grid min-w-0 flex-1 gap-1 text-sm font-semibold text-inherit"><span>{placeholder}</span><textarea

            value={values[key] || ""}
            onChange={(event) => setValue(key, event.target.value)}
            placeholder={placeholder}
            rows={2}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          /></label>
        ))}
        <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit md:col-span-2"><span>Link any open item to its next action or referral</span><input
          value={values["close-carryover"] || ""}
          onChange={(event) => setValue("close-carryover", event.target.value)}
          placeholder="Link any open item to its next action or referral"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs md:col-span-2"
        /></label>
      </div>
      <button
        type="button"
        disabled={!termId || busyId === "create-closeout"}
        onClick={() =>
          void submit(
            {
              mode: "create_closeout",
              termId,
              curriculumSummary: values["close-curriculum"],
              assessmentSummary: values["close-assessment"],
              learnerSupportSummary: values["close-support"],
              integritySummary: values["close-integrity"],
              externalExamSummary: values["close-external"] || null,
              lessonsSummary: values["close-lessons"],
              carryoverReference: values["close-carryover"] || null,
              evidenceReference: values["close-evidence"] || null,
            },
            "create-closeout",
          )
        }
        className="mt-3 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60"
      >
        Prepare close-out
      </button>
    </details>
  );
}

function CloseoutCard({
  item,
  canEdit,
  canSubmit=true,
  values,
  busyId,
  setValue,
  submit,
}: {
  item: KhposOpsAcademicCloseout;
  canEdit: boolean;
  canSubmit?: boolean;
  values: Record<string, string>;
  busyId: string | null;
  setValue: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = `closeout-note-${item.id}`;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    curriculumSummary: item.curriculumSummary,
    assessmentSummary: item.assessmentSummary,
    learnerSupportSummary: item.learnerSupportSummary,
    integritySummary: item.integritySummary,
    externalExamSummary: item.externalExamSummary ?? "",
    lessonsSummary: item.lessonsSummary,
    carryoverReference: item.carryoverReference ?? "",
    evidenceReference: item.evidenceReference ?? "",
  });
  function change(field: keyof typeof draft, next: string) {
    setDraft((current) => ({ ...current, [field]: next }));
  }
  function openEditor() {
    setDraft({
      curriculumSummary: item.curriculumSummary,
      assessmentSummary: item.assessmentSummary,
      learnerSupportSummary: item.learnerSupportSummary,
      integritySummary: item.integritySummary,
      externalExamSummary: item.externalExamSummary ?? "",
      lessonsSummary: item.lessonsSummary,
      carryoverReference: item.carryoverReference ?? "",
      evidenceReference: item.evidenceReference ?? "",
    });
    setEditing(true);
  }
  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black text-slate-500">{item.reference}</p>
          <h3 className="mt-1 text-lg font-black text-slate-950">
            Academic term close-out
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {item.assessmentSummary}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-black capitalize ${statusClass(
            item.status,
          )}`}
        >
          {readable(item.status)}
        </span>
      </div>

      {canEdit && <div className="mt-4">
        <button type="button" disabled={busyId !== null} onClick={() => editing ? setEditing(false) : openEditor()}
          className="rounded-lg border border-brand-300 bg-white px-3 py-2 text-xs font-black text-brand-700">
          {editing ? "Cancel editing" : "Edit academic close-out draft"}
        </button>
        {editing && <div {...actionDestination} className="mt-3 space-y-3 rounded-xl border border-brand-200 bg-white p-3">
          <p className="text-xs text-slate-600">Update your saved draft. The submitted or approved record stays protected.</p>
          {([
            ["curriculumSummary", "Curriculum delivery summary"],
            ["assessmentSummary", "Assessment/exam summary"],
            ["learnerSupportSummary", "Learner-support summary"],
            ["integritySummary", "Integrity/correction summary"],
            ["lessonsSummary", "Institutional learning / lessons"],
            ["externalExamSummary", "External-exam summary (optional)"],
          ] as const).map(([key, label]) => (
            <label className="block text-xs font-bold" key={key}>{label}
              <textarea value={draft[key]} onChange={(event) => change(key, event.target.value)}
                rows={3} className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
            </label>
          ))}
          {([
            ["carryoverReference", "Carry-over / escalation reference"],
            ["evidenceReference", "Close-out evidence reference"],
          ] as const).map(([key, label]) => (
            <label key={key} className="block text-xs font-bold">{label}
              <input value={draft[key]} onChange={(event) => change(key, event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
            </label>
          ))}
          <button type="button" disabled={busyId !== null ||
            !draft.curriculumSummary.trim() || !draft.assessmentSummary.trim() ||
            !draft.learnerSupportSummary.trim() || !draft.integritySummary.trim() || !draft.lessonsSummary.trim()}
            onClick={() => void (async () => {
              const ok = await submit({ mode: "update_closeout", closeoutId: item.id, ...draft }, `edit-closeout-${item.id}`);
              if (ok) setEditing(false);
            })()} className="rounded-lg bg-brand-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50">
            Save close-out changes
          </button>
        </div>}
      </div>}
      <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Approval / revision note</span><textarea
        value={values[noteKey] || ""}
        onChange={(event) => setValue(noteKey, event.target.value)}
        placeholder="Approval / revision note"
        rows={2}
        className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
      /></label>

      <div className="mt-3 flex flex-wrap gap-2">
        {item.status === "draft" && canSubmit ? (
          <MiniButton
            label="Submit for school leader review"
            busy={busyId === `closeout-submit-${item.id}`}
            onClick={() =>
              void submit(
                { mode: "closeout_action", closeoutId: item.id, action: "submit" },
                `closeout-submit-${item.id}`,
              )
            }
          />
        ) : null}
        {item.canApprove && item.status === "in_review" ? (
          <>
            <MiniButton
              label="Approve"
              busy={busyId === `closeout-approve-${item.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "closeout_action",
                    closeoutId: item.id,
                    action: "approve",
                    note: values[noteKey],
                  },
                  `closeout-approve-${item.id}`,
                )
              }
            />
            <MiniButton
              label="Return for revision"
              busy={busyId === `closeout-return-${item.id}`}
              onClick={() =>
                void submit(
                  {
                    mode: "closeout_action",
                    closeoutId: item.id,
                    action: "return_to_draft",
                    note: values[noteKey],
                  },
                  `closeout-return-${item.id}`,
                )
              }
            />
          </>
        ) : null}
        {item.canApprove && item.status === "approved" ? (
          <MiniButton
            label="Close academic term"
            busy={busyId === `closeout-close-${item.id}`}
            onClick={() =>
              void submit(
                {
                  mode: "closeout_action",
                  closeoutId: item.id,
                  action: "close_term",
                  note: values[noteKey] || null,
                },
                `closeout-close-${item.id}`,
              )
            }
          />
        ) : null}
      </div>
    </article>
  );
}

function ActionButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-3 py-2 text-xs font-black text-white disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <BadgeCheck className="size-3.5" />}
      {label}
    </button>
  );
}

function MiniButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-black text-slate-800 disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-3 animate-spin" /> : <ClipboardCheck className="size-3" />}
      {label}
    </button>
  );
}
