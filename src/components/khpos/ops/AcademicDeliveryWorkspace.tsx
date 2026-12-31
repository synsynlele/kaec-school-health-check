"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { CatalogClassPicker, ClassSubjectSetup, useClassSubjectCatalog } from "./ClassSubjectCatalog";
import { ActionFeedback } from "./ActionFeedback";

import { plainLabel } from "@/lib/khpos/plain-language";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  CircleAlert,
  Gauge,
  GraduationCap,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { SimpleTermSetup } from "./SimpleTermSetup";
import { NewAcademicSession } from "./NewAcademicSession";
import { defaultTeachingTerm, teachingAssignmentLabel, teachingTermRows } from "@/lib/khpos/ops/teaching-assignment-view";
import { AcademicRecordManagement } from "@/components/khpos/ops/AcademicRecordManagement";
import type {
  KhposOpsAcademicDeliveryWorkspace,
  KhposOpsAcademicStream,
  KhposOpsAcademicTarget,
} from "@/lib/khpos/ops/academic-delivery";

function readable(value: string | null | undefined) { return plainLabel(value); }

function formatDate(value: string | null | undefined) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(value + "T00:00:00"),
  );
}

function statusClass(status: string) {
  if (["verified", "recovered", "closed", "active"].includes(status)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (["approved", "delivered", "ready"].includes(status)) {
    return "border-brand-200 bg-brand-50 text-brand-800";
  }
  if (
    ["recovery_required", "partial", "missed", "rejected", "evidence_submitted"].includes(
      status,
    )
  ) {
    return "border-amber-200 bg-amber-50 text-amber-900";
  }
  if (status === "cancelled" || status === "archived" || status === "removed") {
    return "border-slate-200 bg-slate-100 text-slate-600";
  }
  return "border-violet-200 bg-violet-50 text-violet-800";
}

export function AcademicDeliveryWorkspace({
  organisationId,
}: {
  organisationId: string;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [workspace, setWorkspace] =
    useState<KhposOpsAcademicDeliveryWorkspace | null>(null);
  const [error, setError] = useState(
    supabase ? "" : "KHP-OS sign-in is not configured.",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [showIndividualTermEditor, setShowIndividualTermEditor] = useState(false);
  const [editingStreamId, setEditingStreamId] = useState<string | null>(null);
  const [termEditReason, setTermEditReason] = useState("");
  const [streamEditReason, setStreamEditReason] = useState("");
  const [curriculumTermId, setCurriculumTermId] = useState("");
  const [curriculumQuery, setCurriculumQuery] = useState("");
  const [curriculumStatus, setCurriculumStatus] = useState("");
  const [curriculumClass, setCurriculumClass] = useState("");
  const [curriculumPageSize, setCurriculumPageSize] = useState(10);
  const [curriculumPage, setCurriculumPage] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  const [success, setSuccess] = useState("");

  const [sessionLabel, setSessionLabel] = useState("");
  const [termCode, setTermCode] = useState("");
  const [termName, setTermName] = useState("");
  const [termStartDate, setTermStartDate] = useState("");
  const [termEndDate, setTermEndDate] = useState("");
  const [termCampusId, setTermCampusId] = useState("");

  const catalog = useClassSubjectCatalog(organisationId);
  const [streamTermId, setStreamTermId] = useState("");
  const [streamCampusId, setStreamCampusId] = useState("");
  const [streamUnitId, setStreamUnitId] = useState("");
  const [classLabel, setClassLabel] = useState("");
  const [sectionLabel, setSectionLabel] = useState("");
  const [subjectLabel, setSubjectLabel] = useState("");
  const [teacherAssignmentId, setTeacherAssignmentId] = useState("");
  const [schemeSource, setSchemeSource] = useState<
    "KSI" | "SIS" | "external" | "manual"
  >("KSI");
  const [schemeReference, setSchemeReference] = useState("");
  const [timetableReference, setTimetableReference] = useState("");
  const [expectedWeeks, setExpectedWeeks] = useState("12");

  const [notes, setNotes] = useState<Record<string, string>>({});
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [selects, setSelects] = useState<Record<string, string>>({});
  const [numbers, setNumbers] = useState<Record<string, string>>({});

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
        "/api/khpos/ops/academic-delivery/" + organisationId,
        {
          headers: { Authorization: "Bearer " + accessToken },
          cache: "no-store",
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        academic?: KhposOpsAcademicDeliveryWorkspace;
        error?: string;
      };

      if (!active) return;
      if (!response.ok || !body.ok || !body.academic) {
        setError(body.error ?? "Academic Delivery could not be loaded.");
        return;
      }

      const next = body.academic;
      setWorkspace(next);
      setStreamCampusId((current) => current || next.campuses[0]?.id || "");
      setStreamUnitId((current) => current || next.units[0]?.id || "");
      setTeacherAssignmentId(
        (current) => current || next.teacherAssignments[0]?.id || "",
      );
      setStreamTermId(
        (current) =>
          current ||
          defaultTeachingTerm(next.terms,next.streams) ||
          "",
      );
      setError("");
    }).catch(() => {
      if (active) setError("Academic Delivery could not be loaded. Check your connection and try again.");
    });

    return () => {
      active = false;
    };
  }, [organisationId, supabase]);

  async function submit(payload: Record<string, unknown>, busyKey: string) {
    const accessToken = await token();
    if (!accessToken) {
      setError("Your session has ended. Sign in again to continue.");
      return false;
    }

    setBusyId(busyKey);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/khpos/ops/academic-delivery/" + organisationId,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + accessToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const body = (await response.json()) as {
        ok?: boolean;
        academic?: KhposOpsAcademicDeliveryWorkspace;
        error?: string;
      };

      if (!response.ok || !body.ok || !body.academic) {
        setError(body.error ?? "Academic Delivery operation could not be completed.");
        return false;
      }

      setWorkspace(body.academic);
      setSuccess(busyKey.startsWith("manage-") ? "Academic record management action completed." : busyKey.startsWith("edit-") ? "Changes saved to the existing record." : "Academic record updated.");
      return true;
    } catch {
      setError("Academic Delivery could not be saved. Check your connection and try again.");
      return false;
    } finally {
    setBusyId(null);
    }
  }
  async function createTerm() {
    if (
      !termCampusId ||
      !sessionLabel.trim() ||
      !termCode.trim() ||
      !termName.trim() ||
      !termStartDate ||
      !termEndDate
    ) {
      setError("Choose the campus (or organisation-wide, if authorised), session, term code/name and dates.");
      return;
    }

    if(!editingTermId && workspace?.terms.some(term=>{
      const campus=termCampusId==="organisation-wide"?null:termCampusId;
      return !["cancelled","removed"].includes(term.status) &&
        (campus===null||term.campusId===null||term.campusId===campus) &&
        ((term.sessionLabel.trim().toLowerCase()===sessionLabel.trim().toLowerCase()&&term.termName.trim().toLowerCase()===termName.trim().toLowerCase())||
          (term.startDate<=termEndDate&&term.endDate>=termStartDate));
    })){
      setError("This term is already saved or overlaps another term. Edit the saved term instead of creating it again.");
      return;
    }

    const ok = await submit(
      {
        mode: editingTermId ? "update_term" : "create_term",
        ...(editingTermId ? { termId: editingTermId } : {}),
        campusId: termCampusId === "organisation-wide" ? null : termCampusId,
        sessionLabel: sessionLabel.trim(),
        termCode: termCode.trim(),
        termName: termName.trim(),
        startDate: termStartDate,
        endDate: termEndDate,
        reason: termEditReason.trim(),
      },
      editingTermId ? "edit-term-" + editingTermId : "create-term",
    );

    if (ok) {
      setEditingTermId(null);
      setShowIndividualTermEditor(false);
      setTermEditReason("");
      setTermCode("");
      setTermName("");
      setTermStartDate("");
      setTermEndDate("");
    }
  }

  const sectionalUnits = workspace?.units.filter(unit => workspace.sectionalStreamUnitIds?.includes(unit.id)) ?? [];
  const selectedSectionalUnit = sectionalUnits.find(unit => unit.id === streamUnitId);
  const streamTeachers = (workspace?.teacherAssignments ?? []).filter(teacher =>
    workspace?.canPlan || (selectedSectionalUnit &&
      (!teacher.unitId || teacher.unitId === selectedSectionalUnit.id) &&
      (!teacher.campusId || teacher.campusId === selectedSectionalUnit.campusId))
  );

  async function createStream() {
    if (!workspace?.canPlan && (!selectedSectionalUnit || !streamTeachers.some(teacher => teacher.id === teacherAssignmentId))) {
      setError("Choose your section and an eligible teacher before creating the stream.");
      return;
    }
    if (
      !streamTermId ||
      !classLabel.trim() ||
      !subjectLabel.trim() ||
      !teacherAssignmentId ||
      !schemeReference.trim() ||
      !timetableReference.trim()
    ) {
      setError(
        "Term, class, subject, Teacher, scheme reference and timetable reference are required.",
      );
      return;
    }

    const weeks = Number(expectedWeeks);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 24) {
      setError("Expected teaching weeks must be between 1 and 24.");
      return;
    }

    const ok = await submit(
      {
        mode: editingStreamId ? "update_stream" : "create_stream",
        ...(editingStreamId ? { streamId: editingStreamId } : {}),
        termId: streamTermId,
        campusId: !workspace?.canPlan ? selectedSectionalUnit?.campusId ?? null : (editingStreamId ? streamCampusId : workspace?.terms.find(term => term.id === streamTermId)?.campusId ?? streamCampusId) || null,
        unitId: streamUnitId || null,
        classLabel: classLabel.trim(),
        sectionLabel: sectionLabel.trim() || null,
        subjectLabel: subjectLabel.trim(),
        subjectCode: null,
        teacherAssignmentId,
        schemeSource,
        schemeReference: schemeReference.trim(),
        schemeVersion: null,
        timetableReference: timetableReference.trim(),
        expectedWeeks: weeks,
        reason: streamEditReason.trim(),
      },
      editingStreamId ? "edit-stream-" + editingStreamId : "create-stream",
    );

    if (ok) {
      setEditingStreamId(null);
      setStreamEditReason("");
      setClassLabel("");
      setSectionLabel("");
      setSubjectLabel("");
      setSchemeReference("");
      setTimetableReference("");
    }
  }

  function editTerm(term: KhposOpsAcademicDeliveryWorkspace["terms"][number]) {
    setEditingTermId(term.id);
    setShowIndividualTermEditor(true);
    setTermEditReason("");
    setTermCampusId(term.campusId ?? "organisation-wide");
    setSessionLabel(term.sessionLabel);
    setTermCode(term.termCode);
    setTermName(term.termName);
    setTermStartDate(term.startDate);
    setTermEndDate(term.endDate);
    setError("");
    requestAnimationFrame(() => document.getElementById("academic-term-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function editStream(stream: KhposOpsAcademicStream) {
    setEditingStreamId(stream.id);
    setStreamEditReason("");
    setStreamTermId(stream.termId);
    setStreamCampusId(stream.campusId ?? "");
    setStreamUnitId(stream.unitId ?? "");
    setClassLabel(stream.classLabel);
    setSectionLabel(stream.sectionLabel ?? "");
    setSubjectLabel(stream.subjectLabel);
    setTeacherAssignmentId(stream.teacherAssignmentId);
    setSchemeSource(stream.schemeSource);
    setSchemeReference(stream.schemeReference);
    setTimetableReference(stream.timetableReference);
    setExpectedWeeks(String(stream.expectedWeeks));
    setError("");
    document.getElementById("academic-stream-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function manageTerm(
    termId: string, action: "archive" | "restore" | "remove", reason: string,
  ) {
    const ok = await submit({ mode: "manage_term", termId, action, reason }, "manage-term-" + termId);
    if (ok && editingTermId === termId) setEditingTermId(null);
    return ok;
  }

  async function manageStream(
    streamId: string, action: "archive" | "restore" | "remove", reason: string,
  ) {
    const ok = await submit({ mode: "manage_stream", streamId, action, reason }, "manage-stream-" + streamId);
    if (ok && editingStreamId === streamId) setEditingStreamId(null);
    return ok;
  }

  if (!workspace && !error) {
    return <LoadingScreen />;
  }

  if (!workspace) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-white">
        <div className="max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
          <CircleAlert className="mx-auto size-9 text-amber-300" />
          <h1 className="mt-4 text-2xl font-black">Academic Delivery unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{error}</p>
          <Link
            href={"/khpos/" + organisationId}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-black text-slate-950"
          >
            <ArrowLeft className="size-4" />
            School overview
          </Link>
        </div>
      </main>
    );
  }

  const termPermissions = workspace.termPermissions;
  const termCampuses = workspace.campuses.filter(c => termPermissions?.campusIds.includes(c.id));
  const canCreateTerm = Boolean(termCampuses.length || termPermissions?.organisationWide);
  const latestSessionYear=workspace.terms.reduce((year,term)=>/^\d{4}\/\d{4}$/.test(term.sessionLabel)&&Number(term.sessionLabel.slice(5))===Number(term.sessionLabel.slice(0,4))+1?Math.max(year,Number(term.sessionLabel.slice(0,4))):year,new Date().getFullYear()-1);
  const suggestedSession=(latestSessionYear+1)+"/"+(latestSessionYear+2);

  const canManageTerm = (term: KhposOpsAcademicDeliveryWorkspace["terms"][number]) => term.campusId
    ? Boolean(termPermissions?.campusIds.includes(term.campusId))
    : Boolean(termPermissions?.legacyOrganisationWide);
  const visibleTerms = workspace.terms.filter((term) => showArchived || !["archived", "removed"].includes(term.status));
  const selectedTeachingTermId = visibleTerms.some(term=>term.id===curriculumTermId) ? curriculumTermId : defaultTeachingTerm(visibleTerms,workspace.streams);
  const selectedTeachingTerm = visibleTerms.find(term=>term.id===selectedTeachingTermId);
  const curriculumStreams = teachingTermRows(workspace,selectedTeachingTermId,showArchived);
  const teachingLabel=(stream:KhposOpsAcademicStream)=>teachingAssignmentLabel(stream,selectedTeachingTerm);
  const scheduledTotal=curriculumStreams.filter(stream=>teachingLabel(stream)==="Timetable ready").length;
  const unscheduledTotal=curriculumStreams.filter(stream=>teachingLabel(stream)==="No timetable periods").length;
  const otherTotal=curriculumStreams.length-scheduledTotal-unscheduledTotal;
  const curriculumClasses = [...new Set(curriculumStreams.map(stream => stream.classLabel))].sort();
  const curriculumStatuses = [...new Set(curriculumStreams.map(teachingLabel))].sort();
  const curriculumWords = curriculumQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visibleStreams = curriculumStreams.filter(stream => {
    const searchText = [stream.classLabel, stream.sectionLabel, stream.subjectLabel, stream.subjectCode, stream.teacherDisplay, stream.schemeReference].join(" ").toLowerCase();
    return (!curriculumStatus || teachingLabel(stream) === curriculumStatus) &&
      (!curriculumClass || stream.classLabel === curriculumClass) && curriculumWords.every(word => searchText.includes(word));
  });
  const curriculumPages = Math.max(1, Math.ceil(visibleStreams.length / curriculumPageSize));
  const shownCurriculumPage = Math.min(curriculumPage, curriculumPages - 1);
  const curriculumOffset = shownCurriculumPage * curriculumPageSize;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <ActionFeedback busy={Boolean(busyId)} error={error ?? ""} notice={success ?? ""} onDismiss={() => { setError(""); setSuccess(""); }} />
      <section className="khpos-hero bg-gradient-to-br from-slate-950 via-brand-950 to-brand-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-full border border-mint-300/30 bg-mint-300/10 px-3 py-1 text-xs font-bold text-mint-200">
              School operations
            </span>
            <div className="flex flex-wrap gap-2">
              <Link
                href={"/khpos/" + organisationId + "/learning-intelligence"}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-black"
              >
                <Gauge className="size-4" />
                KSI Learning Intelligence
              </Link>
              <Link
                href={"/khpos/" + organisationId}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-black"
              >
                <ArrowLeft className="size-4" />
                School overview
              </Link>
            </div>
          </div>

          <h1 className="mt-6 text-3xl font-black tracking-tight sm:text-5xl">
            Teaching plans
          </h1>
          <p className="mt-4 max-w-4xl text-sm leading-7 text-brand-100 sm:text-base">
            Planned is not Delivered. Delivered is not Verified. Missed or weak
            learning remains visible as academic debt until recovery evidence is
            independently verified.
          </p>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {[
              ["Active terms", workspace.summary.activeTerms],
              ["Streams", workspace.summary.visibleStreams],
              ["Targets", workspace.summary.plannedTargets],
              ["Verified", workspace.summary.verifiedTargets],
              ["Open debt", workspace.summary.openDebt],
              ["Overdue debt", workspace.summary.overdueDebt],
              ["Obs. follow-up", workspace.summary.openObservationFollowUp],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-2xl border border-white/10 bg-white/10 p-4"
              >
                <p className="text-[11px] font-bold text-brand-100">{label}</p>
                <p className="mt-1 text-2xl font-black">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}
        {success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{success}</p>}

        <section className="grid gap-4 lg:grid-cols-2">
          <InfoCard
            title="Execution principle"
            text={workspace.principle}
            tone="green"
          />
          <InfoCard
            title="Technology boundary"
            text={workspace.technologyBoundary}
            tone="brand"
          />
        </section>

        {(workspace.canPlan || sectionalUnits.length > 0) && (
          <div className="flex flex-wrap gap-3">
            <Link href={`/khpos/${organisationId}/teaching-presence?tab=lessons`} className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-sm font-bold text-brand-800">
              Weekly timetable
            </Link>
            <Link href={`/khpos/${organisationId}/teaching-presence?tab=exams`} className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-sm font-bold text-brand-800">
              Tests and exams timetable
            </Link>
          </div>
        )}

        <section id="academic-calendar" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <header>
            <h2 className="text-2xl font-black text-slate-900">Academic calendar</h2>
            <p className="mt-1 text-sm text-slate-600">Set the dates once for the whole year. Reuse or edit the timetable only when you prepare each term.</p>
            <ol aria-label="Academic calendar workflow" className="mt-3 grid gap-2 sm:grid-cols-3">
              <li className="rounded-xl bg-brand-50 p-2 text-sm font-bold text-brand-900">1. Prepare session</li>
              <li className="rounded-xl bg-slate-50 p-2 text-sm font-bold text-slate-800">2. Review timetable</li>
              <li className="rounded-xl bg-slate-50 p-2 text-sm font-bold text-slate-800">3. Activate term</li>
            </ol>
          </header>
        {workspace.canPlan && termCampuses.length>0 && <NewAcademicSession campuses={termCampuses} suggestedSession={suggestedSession} busy={busyId!==null}
          onCreate={payload=>submit(payload,"prepare-session")} />}
            {workspace.canPlan && (canCreateTerm || editingTermId) && <div id="academic-term-editor" className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-4">
              <button type="button" aria-expanded={showIndividualTermEditor||Boolean(editingTermId)} aria-controls="individual-term-fields" onClick={()=>{
                if(editingTermId)return;
                setShowIndividualTermEditor(open=>!open);
              }} className="flex min-h-11 w-full items-center justify-between text-left text-sm font-bold text-slate-700">
                {editingTermId?"Edit saved term":"Add an individual term (exception only)"}
                <span aria-hidden="true">{showIndividualTermEditor||editingTermId?"−":"+"}</span>
              </button>
              {(showIndividualTermEditor||editingTermId)&&<div id="individual-term-fields">
              {!editingTermId&&<p className="text-sm text-slate-600">Use this only if a single term is missing or you need a custom term. A new session already creates all three terms.</p>}
              {editingTermId && <p className="mt-2 text-sm text-amber-800">Changes will update this record, not create another. Approved or active terms require a documented reason and preserve revision history.</p>}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <select
                  value={termCampusId}
                  onChange={(event) => setTermCampusId(event.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                >
                  <option value="">Choose campus explicitly</option>
                  {(termPermissions?.organisationWide || (editingTermId && termPermissions?.legacyOrganisationWide && termCampusId === "organisation-wide")) && <option value="organisation-wide">Organisation-wide</option>}
                  {termCampuses.map((campus) => (
                    <option key={campus.id} value={campus.id}>
                      {campus.name}
                    </option>
                  ))}
                </select>
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Session e.g. 2026/2027</span><input
                  value={sessionLabel}
                  onChange={(event) => setSessionLabel(event.target.value)}
                  placeholder="Session e.g. 2026/2027"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                /></label>
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Term code e.g. TERM-1</span><input
                  value={termCode}
                  onChange={(event) => setTermCode(event.target.value)}
                  placeholder="Term code e.g. TERM-1"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                /></label>
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Term name</span><input
                  value={termName}
                  onChange={(event) => setTermName(event.target.value)}
                  placeholder="Term name"
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                /></label>
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Term starts</span><input
                  type="date"
                  value={termStartDate}
                  onChange={(event) => setTermStartDate(event.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                /></label>
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Term ends</span><input
                  type="date"
                  value={termEndDate}
                  onChange={(event) => setTermEndDate(event.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                /></label>
              </div>
              {editingTermId && <label className="mt-3 block text-xs font-bold text-slate-700">Reason for correcting this academic term
                <textarea value={termEditReason} onChange={(event) => setTermEditReason(event.target.value)}
                  rows={2} maxLength={2000} placeholder="Describe the change and why it is necessary"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
              </label>}
              <button
                type="button"
                onClick={() => void createTerm()}
                disabled={!termCampusId || busyId !== null || Boolean(editingTermId && workspace.terms.find((term) => term.id === editingTermId)?.status !== "draft" && termEditReason.trim().length < 10)}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-brand-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
              >
                {busyId !== null ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <BookOpenCheck className="size-3.5" />
                )}
                {editingTermId ? "Save term changes" : "Create draft term"}
              </button>
              {editingTermId && <button type="button" disabled={busyId !== null} onClick={() => {setEditingTermId(null);setShowIndividualTermEditor(false);setTermCode("");setTermName("");setTermStartDate("");setTermEndDate("");setTermEditReason("");}} className="ml-3 rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel editing</button>}
              </div>}
            </div>}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <p className="text-sm font-black text-slate-900">School record management</p>
            <p className="text-xs text-slate-600">Approved records can be corrected with reasons and audit history. Archived records remain available for restoration.</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-brand-800">
            <input type="checkbox" checked={showArchived} onChange={(event) => { setShowArchived(event.target.checked); setCurriculumStatus(""); setCurriculumClass(""); setCurriculumPage(0); }} />
            Show archived and removed ({workspace.terms.filter((term) => ["archived", "removed"].includes(term.status)).length + workspace.streams.filter((stream) => ["archived", "removed"].includes(stream.status)).length})
          </label>
        </div>

        <section>
          <p className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">
            Saved term dates
          </p>
          <h2 className="mt-2 text-xl font-black">Review timetable and activate each term</h2>
          <p className="mt-1 text-sm text-slate-600">Do not recreate a saved term. Review its timetable, then activate when the previous term is closed and the school is ready.</p>
          {visibleTerms.length === 0 ? (
            <Empty text={showArchived ? "No academic term records exist." : "No visible academic terms. Select Show archived and removed to see previous records."} />
          ) : (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {<RecordPagination items={visibleTerms} renderItem={(term) => (
                <article
                  key={term.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-black">
                        {term.sessionLabel} · {term.termName}
                      </p>
                      <p className="text-xs font-semibold text-slate-600">{term.campusId ? workspace.campuses.find(c => c.id === term.campusId)?.name ?? "Campus" : "Organisation-wide"}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(term.startDate)} → {formatDate(term.endDate)}
                      </p>
                    </div>
                    <Badge status={term.status} />
                  </div>
                  {workspace.canPlan && canManageTerm(term) && (term.status === "draft" || (term.status === "active" && term.startDate > new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Lagos"}))) && (() => {
                    const campus = term.campusId ?? (workspace.campuses.length === 1 ? workspace.campuses[0].id : null);
                    const prior=workspace.terms.filter(previous=>previous.id!==term.id&&previous.endDate<term.startDate&&(previous.campusId===campus||previous.campusId===null));
                    const sameSession=prior.filter(previous=>previous.sessionLabel===term.sessionLabel&&["active","closed"].includes(previous.status)).sort((a,b)=>b.endDate.localeCompare(a.endDate))[0];
                    const startYear=Number(term.sessionLabel.slice(0,4));
                    const previousSession=(startYear-1)+"/"+startYear;
                    const priorThird=term.termName.trim().toLowerCase()==="first term" && term.sessionLabel===startYear+"/"+(startYear+1)?
                      prior.filter(previous=>previous.sessionLabel===previousSession&&previous.termName.trim().toLowerCase()==="third term"&&["active","closed"].includes(previous.status)).sort((a,b)=>b.endDate.localeCompare(a.endDate))[0]:undefined;
                    const source=sameSession??priorThird;
                    return campus && source ? <div className="mt-3"><SimpleTermSetup key={term.id} school={organisationId} scope={{campus,source:source.id,target:term.id}} /></div> : null;
                  })()}
                  {workspace.canPlan && canManageTerm(term) && ["draft", "active"].includes(term.status) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={busyId !== null} onClick={() => editTerm(term)} className="rounded-full border border-brand-500 px-3 py-2 text-xs font-black text-brand-700">
                        {term.status==="draft"?"Edit term details":"Edit approved term details"}
                      </button>
                      {term.status === "active" && <Link href={`/khpos/${organisationId}/academic-assurance?closeTerm=${term.id}`} className="inline-flex min-h-11 items-center rounded-full border border-amber-600 px-3 py-2 text-xs font-black text-amber-900">Close term</Link>}
                      {term.status === "draft" && <button
                        type="button"
                        onClick={() =>
                          void submit(
                            {
                              mode: "term_action",
                              termId: term.id,
                              action: "activate",
                              note: "Approved academic execution baseline activated.",
                            },
                            "activate-term-" + term.id,
                          )
                        }
                        className="rounded-full bg-emerald-700 px-3 py-2 text-xs font-black text-white"
                      >
                        Activate term
                      </button>}
                      {term.status === "draft" && <button
                        type="button"
                        onClick={() =>
                          void submit(
                            {
                              mode: "term_action",
                              termId: term.id,
                              action: "cancel",
                              note: "Draft term cancelled before activation.",
                            },
                            "cancel-term-" + term.id,
                          )
                        }
                        className="rounded-full border border-slate-200 px-3 py-2 text-xs font-black text-slate-600"
                      >
                        Cancel
                      </button>}
                    </div>
                  )}
                  {workspace.canPlan && canManageTerm(term) && term.status === "closed" && <Link href={`/khpos/${organisationId}/academic-assurance?closeTerm=${term.id}`} className="mt-3 inline-flex rounded-lg border px-3 py-2 text-xs font-bold text-brand-700">{term.academicReviewPending ? "Academic review pending · Continue" : "Academic review"}</Link>}
                  {workspace.canPlan && canManageTerm(term) && <AcademicRecordManagement
                    kind="term" status={term.status} revisionNumber={term.revisionNumber}
                    archivedAt={term.archivedAt} archiveReason={term.archiveReason} removedAt={term.removedAt} history={term.history}
                    busy={busyId !== null} onManage={(action, reason) => manageTerm(term.id, action, reason)}
                  />}
                </article>
              )} />}
            </div>
          )}
        </section>

        </section>

        {workspace.canPlan && <ClassSubjectSetup catalog={catalog} campuses={workspace.campuses} />}

        {(workspace.canPlan || sectionalUnits.length > 0) && (
          <section>
            <div id="academic-stream-editor" className="scroll-mt-6 rounded-[30px] border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-violet-700">
                Curriculum delivery stream
              </p>
              <h2 className="mt-2 text-xl font-black">
                {editingStreamId ? "Edit curriculum execution record" : "Link the scheme of work and timetable"}
              </h2>
              {editingStreamId && <p className="mt-2 text-sm text-amber-800">Update the existing curriculum record. Approved or active changes are logged and checked against related academic evidence.</p>}
              {workspace.teacherAssignments.length === 0 ? (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  No active Teacher role assignment exists yet. Activate real Teachers in Staff before creating delivery streams.
                </p>
              ) : (
                <>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {!workspace.canPlan && <label className="grid gap-1 text-sm font-semibold">
                      Your section
                      <select value={streamUnitId} onChange={event => {
                        setStreamUnitId(event.target.value);
                        setStreamTermId("");
                        setTeacherAssignmentId("");
                      }} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
                        <option value="">Choose section</option>
                        {sectionalUnits.map(unit => <option key={unit.id} value={unit.id}>
                          {unit.name}{unit.campusId ? " · " + (workspace.campuses.find(campus => campus.id === unit.campusId)?.name ?? "") : ""}
                        </option>)}
                      </select>
                    </label>}
                    <select
                      value={streamTermId}
                      disabled={Boolean(editingStreamId)}
                      onChange={(event) => setStreamTermId(event.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    >
                      <option value="">Choose term</option>
                      {workspace.terms
                        .filter(term => ["draft", "active"].includes(term.status) || term.id === streamTermId)
                        .filter(term => workspace.canPlan || !term.campusId || term.campusId === selectedSectionalUnit?.campusId)
                        .map((term) => (
                          <option key={term.id} value={term.id}>
                            {term.sessionLabel} · {term.termName}
                          </option>
                        ))}
                    </select>
                    <select
                      value={teacherAssignmentId}
                      onChange={(event) =>
                        setTeacherAssignmentId(event.target.value)
                      }
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    >
                      <option value="">Choose teacher</option>
                      {streamTeachers.map((teacher) => (
                        <option key={teacher.id} value={teacher.id}>
                          {teacher.displayName}
                        </option>
                      ))}
                    </select>
                    {workspace.canPlan && <Link href={`/khpos/${organisationId}/team#learning-sections`} className="inline-flex min-h-11 items-center text-sm font-bold text-brand-700 underline sm:col-span-2">Missing a preschool or primary section? Manage learning sections</Link>}
                    <CatalogClassPicker entries={catalog.entries}
                      campusId={selectedSectionalUnit?.campusId ?? workspace.terms.find(term => term.id === streamTermId)?.campusId ?? streamCampusId}
                      onPick={(label, section) => { setClassLabel(label); setSectionLabel(section); }} />
                    <input
                      value={classLabel}
                      onChange={(event) => setClassLabel(event.target.value)}
                      aria-label="Class or learning group" placeholder="Class / group e.g. Nursery 1, Primary 3 or JSS 1"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    />
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Section e.g. A</span><input
                      value={sectionLabel}
                      onChange={(event) => setSectionLabel(event.target.value)}
                      placeholder="Section e.g. A"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    /></label>
                    {catalog.entries.some(entry => entry.available !== false && entry.campusId === null) && <label className="grid gap-1 text-sm font-semibold">
                      Choose a saved subject
                      <select value="" onChange={event => { if (event.target.value) setSubjectLabel(event.target.value); }}
                        className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
                        <option value="">Select to fill subject</option>
                        {catalog.entries.filter(entry => entry.available !== false && entry.campusId === null).map(entry =>
                          <option key={entry.id} value={entry.label}>{entry.label}</option>)}
                      </select>
                    </label>}
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Subject / learning area</span><input
                      value={subjectLabel}
                      onChange={(event) => setSubjectLabel(event.target.value)}
                      placeholder="Subject / learning area"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    /></label>
                    <select
                      value={schemeSource}
                      onChange={(event) =>
                        setSchemeSource(
                          event.target.value as
                            | "KSI"
                            | "SIS"
                            | "external"
                            | "manual",
                        )
                      }
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    >
                      <option value="KSI">KSI</option>
                      <option value="SIS">SIS</option>
                      <option value="external">External approved source</option>
                      <option value="manual">Controlled manual source</option>
                    </select>
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Approved scheme reference</span><input
                      value={schemeReference}
                      onChange={(event) => setSchemeReference(event.target.value)}
                      placeholder="Approved scheme reference"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    /></label>
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Approved timetable reference</span><input
                      value={timetableReference}
                      onChange={(event) =>
                        setTimetableReference(event.target.value)
                      }
                      placeholder="Approved timetable reference"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    /></label>
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Weeks</span><input
                      type="number"
                      min={1}
                      max={24}
                      value={expectedWeeks}
                      onChange={(event) => setExpectedWeeks(event.target.value)}
                      placeholder="Weeks"
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    /></label>
                  </div>
                  {editingStreamId && <label className="mt-3 block text-xs font-bold text-slate-700">Reason for correcting curriculum execution
                    <textarea value={streamEditReason} onChange={(event) => setStreamEditReason(event.target.value)}
                      rows={2} maxLength={2000} placeholder="Explain the correction and its impact"
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
                  </label>}
                  <button
                    type="button"
                    onClick={() => void createStream()}
                    disabled={busyId !== null || Boolean(editingStreamId && workspace.streams.find((stream) => stream.id === editingStreamId)?.status !== "draft" && streamEditReason.trim().length < 10)}
                    className="mt-4 rounded-full bg-violet-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                  >
                    {editingStreamId ? "Save curriculum changes" : "Create delivery stream"}
                  </button>
                  {editingStreamId && <button type="button" disabled={busyId !== null} onClick={() => setEditingStreamId(null)} className="ml-3 rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel editing</button>}
                </>
              )}
            </div>
          </section>
        )}
        <section id="teaching-assignments" className="scroll-mt-6">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">
            Curriculum execution
          </p>
          <h2 className="mt-2 text-2xl font-black">
            Teaching assignments, targets and follow-up
          </h2>
          <div className="mt-4 rounded-2xl border bg-white p-4 space-y-3">
            <label className="block text-sm font-bold">Teaching term
              <select value={selectedTeachingTermId} onChange={event=>{setCurriculumTermId(event.target.value);setCurriculumClass("");setCurriculumStatus("");setCurriculumQuery("");setCurriculumPage(0);}} className="mt-1 block w-full min-w-0 rounded-lg border p-2 font-normal">
                {visibleTerms.map(term=><option key={term.id} value={term.id}>{term.sessionLabel} · {term.termName} · {term.status==="closed"?"History":readable(term.status)}{term.campusId?" · "+(workspace.campuses.find(c=>c.id===term.campusId)?.name??"Campus"):" · Organisation-wide"}</option>)}
              </select>
            </label>
            {selectedTeachingTerm && <p className="text-sm text-slate-600">{selectedTeachingTerm.status==="closed"?"Closed term history. Past teacher assignments cannot be edited.":"Curriculum approval and the weekly timetable are separate. Prepared assignments can be scheduled without approving a new scheme."}</p>}
            <div className="flex flex-wrap gap-2 text-xs font-semibold" role="status">
              <span className="rounded-lg bg-slate-100 px-3 py-2">{curriculumStreams.length} assignments</span>
              {selectedTeachingTerm && ["active","draft"].includes(selectedTeachingTerm.status) && <>
                <span className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{scheduledTotal} timetable ready</span>
                <button type="button" onClick={()=>{setCurriculumStatus("No timetable periods");setCurriculumClass("");setCurriculumQuery("");setCurriculumPage(0);}} disabled={unscheduledTotal===0} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 disabled:opacity-60">{unscheduledTotal} no timetable periods</button>
                {otherTotal>0&&<span className="rounded-lg bg-slate-100 px-3 py-2">{otherTotal} other / review</span>}
              </>}
            </div>
            {selectedTeachingTerm && selectedTeachingTerm.status !== "closed" && <div className="space-y-2 text-sm text-slate-600">
              <p>Timetable ready means periods are prepared, not that curriculum approval or learner publication is complete. Review missing periods and publish the reviewed learner timetable separately in Teaching Presence.</p>
              <div className="flex flex-wrap gap-3"><Link href={`/khpos/${organisationId}/teaching-presence?tab=lessons`} className="font-bold text-brand-700 underline">Review weekly timetable and publication</Link><Link href={`/khpos/${organisationId}/calendar`} className="font-bold text-brand-700 underline">Review midterm and holiday closures</Link></div>
            </div>}
          </div>
          <div className="mt-4 grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-bold">Search curriculum records
              <input type="search" className="mt-1 w-full rounded-lg border p-2 font-normal" value={curriculumQuery} placeholder="Class, subject or teacher"
                onChange={event => { setCurriculumQuery(event.target.value); setCurriculumPage(0); }} />
            </label>
            <label className="text-sm font-bold">Class
              <select className="mt-1 w-full rounded-lg border p-2 font-normal" value={curriculumClass} onChange={event => { setCurriculumClass(event.target.value); setCurriculumPage(0); }}>
                <option value="">All classes</option>{curriculumClasses.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="text-sm font-bold">Status
              <select className="mt-1 w-full rounded-lg border p-2 font-normal capitalize" value={curriculumStatus} onChange={event => { setCurriculumStatus(event.target.value); setCurriculumPage(0); }}>
                <option value="">All statuses</option>{curriculumStatuses.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="text-sm font-bold">Records per page
              <select className="mt-1 w-full rounded-lg border p-2 font-normal" value={curriculumPageSize} onChange={event => { setCurriculumPageSize(Number(event.target.value)); setCurriculumPage(0); }}>
                {[10, 20, 50].map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <p role="status">{visibleStreams.length ? `Showing ${curriculumOffset + 1}–${Math.min(curriculumOffset + curriculumPageSize, visibleStreams.length)} of ${visibleStreams.length}` : "0 matching records"}</p>
            <div className="flex gap-2">
              <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={shownCurriculumPage === 0} onClick={() => setCurriculumPage(shownCurriculumPage - 1)}>Previous</button>
              <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={shownCurriculumPage + 1 >= curriculumPages} onClick={() => setCurriculumPage(shownCurriculumPage + 1)}>Next</button>
            </div>
          </div>
          {visibleStreams.length === 0 ? (
            <Empty text={curriculumQuery || curriculumStatus || curriculumClass ? "No curriculum records match these filters." : "No curriculum execution records in this view."} />
          ) : (
            <div className="mt-5 space-y-5">
              {visibleStreams.slice(curriculumOffset, curriculumOffset + curriculumPageSize).map((stream) => (
                <StreamCard
                  key={stream.id}
                  stream={stream}
                  workspace={workspace}
                  busyId={busyId}
                  notes={notes}
                  refs={refs}
                  dates={dates}
                  selects={selects}
                  numbers={numbers}
                  setNote={(key, value) =>
                    setNotes((current) => ({ ...current, [key]: value }))
                  }
                  setRef={(key, value) =>
                    setRefs((current) => ({ ...current, [key]: value }))
                  }
                  setDate={(key, value) =>
                    setDates((current) => ({ ...current, [key]: value }))
                  }
                  setSelect={(key, value) =>
                    setSelects((current) => ({ ...current, [key]: value }))
                  }
                  setNumber={(key, value) =>
                    setNumbers((current) => ({ ...current, [key]: value }))
                  }
                  submit={submit}
                  onEditDraft={() => editStream(stream)}
                  onManage={(action, reason) => manageStream(stream.id, action, reason)}
                />
              ))}
            </div>
          )}
        </section>

        <section>
          <p className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">
            Teaching quality
          </p>
          <h2 className="mt-2 text-2xl font-black">Observation follow-up</h2>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
            Observation records specific practice and improvement evidence. It
            is not a teacher ranking and does not create automatic discipline.
          </p>
          {workspace.observations.length === 0 ? (
            <Empty text="No teaching observation is visible yet." />
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {<RecordPagination preserveDrafts items={workspace.observations} renderItem={(observation) => {
                const noteKey = "obs-follow-note-" + observation.id;
                const refKey = "obs-follow-ref-" + observation.id;
                return (
                  <article
                    key={observation.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex gap-2">
                      <span className="rounded-full bg-slate-950 px-3 py-1 text-[10px] font-black capitalize text-white">
                        {readable(observation.observationType)}
                      </span>
                      <Badge status={observation.followUpStatus} />
                    </div>
                    <p className="mt-3 text-sm font-black">Observed strengths</p>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {observation.strengths}
                    </p>
                    {observation.requiredAction && (
                      <p className="mt-3 text-sm leading-6 text-slate-600">
                        <strong>Follow-up:</strong> {observation.requiredAction} ·{" "}
                        {formatDate(observation.actionDueDate)}
                      </p>
                    )}

                    {observation.isObservedTeacher &&
                      observation.followUpStatus === "open" && (
                        <div className="mt-4 grid gap-2">
                          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>What did you change?</span><textarea
                            value={notes[noteKey] ?? ""}
                            onChange={(event) =>
                              setNotes((current) => ({
                                ...current,
                                [noteKey]: event.target.value,
                              }))
                            }
                            placeholder="What did you change?"
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                          /></label>
                          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Evidence reference</span><input
                            value={refs[refKey] ?? ""}
                            onChange={(event) =>
                              setRefs((current) => ({
                                ...current,
                                [refKey]: event.target.value,
                              }))
                            }
                            placeholder="Evidence reference"
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                          /></label>
                          <SmallButton
                            label="Submit follow-up"
                            onClick={() =>
                              void submit(
                                {
                                  mode: "observation_action",
                                  observationId: observation.id,
                                  action: "submit_followup",
                                  note: notes[noteKey] ?? "",
                                  reference: refs[refKey] ?? "",
                                },
                                "obs-submit-" + observation.id,
                              )
                            }
                          />
                        </div>
                      )}

                    {observation.canMonitor &&
                      observation.followUpStatus === "evidence_submitted" && (
                        <div className="mt-4 flex gap-2">
                          <SmallButton
                            label="Verify follow-up"
                            onClick={() =>
                              void submit(
                                {
                                  mode: "observation_action",
                                  observationId: observation.id,
                                  action: "verify_followup",
                                },
                                "obs-verify-" + observation.id,
                              )
                            }
                          />
                          <SmallButton
                            label="Reopen"
                            secondary
                            onClick={() =>
                              void submit(
                                {
                                  mode: "observation_action",
                                  observationId: observation.id,
                                  action: "reopen_followup",
                                  note:
                                    notes[noteKey] ??
                                    "Follow-up evidence needs additional correction.",
                                },
                                "obs-reopen-" + observation.id,
                              )
                            }
                          />
                        </div>
                      )}
                  </article>
                );
              }} />}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function InfoCard({
  title,
  text,
  tone,
}: {
  title: string;
  text: string;
  tone: "green" | "brand";
}) {
  const green = tone === "green";
  return (
    <div
      className={
        "rounded-[28px] border p-5 " +
        (green
          ? "border-emerald-200 bg-emerald-50"
          : "border-brand-200 bg-brand-50")
      }
    >
      <div className="flex gap-3">
        {green ? (
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" />
        ) : (
          <GraduationCap className="mt-0.5 size-5 shrink-0 text-brand-700" />
        )}
        <div>
          <p
            className={
              "text-sm font-black " +
              (green ? "text-emerald-950" : "text-brand-950")
            }
          >
            {title}
          </p>
          <p
            className={
              "mt-1 text-sm leading-6 " +
              (green ? "text-emerald-900/80" : "text-brand-900/80")
            }
          >
            {text}
          </p>
        </div>
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-4 rounded-[28px] border border-dashed border-slate-300 bg-white p-7 text-center text-sm font-semibold text-slate-500">
      {text}
    </div>
  );
}

function Badge({ status }: { status: string }) {
  return (
    <span
      className={
        "rounded-full border px-2.5 py-1 text-[10px] font-black capitalize " +
        statusClass(status)
      }
    >
      {readable(status)}
    </span>
  );
}

function SmallButton({
  label,
  onClick,
  secondary = false,
}: {
  label: string;
  onClick: () => void;
  secondary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        secondary
          ? "rounded-full border border-slate-300 bg-white px-3 py-2 text-[11px] font-black text-slate-700"
          : "rounded-full bg-slate-950 px-3 py-2 text-[11px] font-black text-white"
      }
    >
      {label}
    </button>
  );
}

function StreamCard({
  stream,
  workspace,
  busyId,
  notes,
  refs,
  dates,
  selects,
  numbers,
  setNote,
  setRef,
  setDate,
  setSelect,
  setNumber,
  submit,
  onEditDraft,
  onManage,
}: {
  stream: KhposOpsAcademicStream;
  workspace: KhposOpsAcademicDeliveryWorkspace;
  busyId: string | null;
  notes: Record<string, string>;
  refs: Record<string, string>;
  dates: Record<string, string>;
  selects: Record<string, string>;
  numbers: Record<string, string>;
  setNote: (key: string, value: string) => void;
  setRef: (key: string, value: string) => void;
  setDate: (key: string, value: string) => void;
  setSelect: (key: string, value: string) => void;
  setNumber: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
  onEditDraft: () => void;
  onManage: (action: "archive" | "restore" | "remove", reason: string) => Promise<boolean>;
}) {
  const weekKey = "week-" + stream.id;
  const targetKey = "target-" + stream.id;
  const targetRefKey = "target-ref-" + stream.id;
  const startKey = "target-start-" + stream.id;
  const endKey = "target-end-" + stream.id;
  const teacherKey = "teacher-" + stream.id;
  const timetableKey = "timetable-" + stream.id;
  const changeNoteKey = "change-note-" + stream.id;
  const obsStrengthKey = "obs-strength-" + stream.id;
  const obsActionKey = "obs-action-" + stream.id;
  const obsDueKey = "obs-due-" + stream.id;

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap gap-2">
            <span className={"rounded-full border px-2.5 py-1 text-xs font-bold "+(teachingAssignmentLabel(stream,workspace.terms.find(term=>term.id===stream.termId))==="Timetable ready"?"bg-emerald-50 text-emerald-800 border-emerald-200":"bg-slate-50 text-slate-700 border-slate-200")}>{teachingAssignmentLabel(stream,workspace.terms.find(term=>term.id===stream.termId))}</span>
            {stream.status!=="draft" && <Badge status={stream.status}/> }
            {stream.schedulePrepared && stream.status === "draft" && <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-700">Curriculum approval pending</span>}
            <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-black text-slate-600">
              {stream.schemeSource}
            </span>
          </div>
          <h3 className="mt-3 text-xl font-black">
            {stream.classLabel}
            {stream.sectionLabel ? " " + stream.sectionLabel : ""} ·{" "}
            {stream.subjectLabel}
          </h3>
          <p className="mt-1 text-sm font-bold text-brand-700">
            Teacher: {stream.teacherDisplay}
          </p>
          <p className="mt-2 text-xs text-slate-600">{workspace.terms.find(term=>term.id===stream.termId)?.termName??"Term unavailable"} · {typeof stream.activePeriodCount==="number"?stream.activePeriodCount+" weekly period(s)":"Period count unavailable"}</p>
          <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer font-semibold">Scheme and timetable references</summary>
          <p className="mt-2 break-words text-xs text-slate-500">
            Scheme: {stream.schemeReference}
          </p>
          <p className="mt-1 break-words text-xs text-slate-500">
            Timetable: {stream.timetableReference}
          </p></details>
        </div>
        <div className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
          {stream.targets.length} target(s) · {stream.expectedWeeks} weeks
        </div>
      </div>

      {stream.canPlan && workspace.terms.some(term=>term.id===stream.termId&&["draft","active"].includes(term.status)) && ["draft", "approved", "active"].includes(stream.status) && (
        <button type="button" disabled={busyId !== null} onClick={onEditDraft} className="mt-4 rounded-full border border-brand-500 px-4 py-2 text-xs font-black text-brand-700">
          {stream.status === "draft" ? "Edit curriculum details" : "Edit approved curriculum execution"}
        </button>
      )}
      {stream.canPlan && <AcademicRecordManagement
        kind="stream" status={stream.status} revisionNumber={stream.revisionNumber}
        archivedAt={stream.archivedAt} archiveReason={stream.archiveReason} removedAt={stream.removedAt} history={stream.history}
        busy={busyId !== null} onManage={onManage}
      />}
              {stream.canPlan && stream.campusId && workspace.termPermissions?.campusIds.includes(stream.campusId) &&
                (["approved", "active"].includes(stream.status) || (stream.status==="draft"&&stream.scheduleManaged)) &&
                workspace.terms.some(term=>term.id===stream.termId&&["draft","active"].includes(term.status)) && (
                <details className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <summary className="cursor-pointer text-sm font-black text-emerald-900">Change teacher</summary>
                  <p className="mt-1 text-xs text-slate-600">Choose the replacement teacher. Existing periods and recorded teaching history stay in place.</p>
                  <select
                    value={selects[teacherKey] ?? stream.teacherAssignmentId}
                    onChange={(event) => setSelect(teacherKey, event.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    {!workspace.teacherAssignments.some(teacher=>teacher.id===(selects[teacherKey]??stream.teacherAssignmentId))&&<option value={stream.teacherAssignmentId}>Previous teacher unavailable — choose replacement</option>}
                    {workspace.teacherAssignments.filter(teacher=>(teacher.campusId===null||teacher.campusId===stream.campusId)&&(teacher.unitId===null||teacher.unitId===stream.unitId)).map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.displayName}
                      </option>
                    ))}
                  </select>
                  <details className="mt-2"><summary className="cursor-pointer text-xs font-bold text-slate-700">Timetable reference (optional)</summary><input
                    value={refs[timetableKey] ?? stream.timetableReference}
                    onChange={(event) =>
                      setRef(timetableKey, event.target.value)
                    }
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  /></details>
                  <label className="mt-2 grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Reason for replacing the teacher</span><textarea
                    value={notes[changeNoteKey] ?? ""}
                    onChange={(event) =>
                      setNote(changeNoteKey, event.target.value)
                    }
                    placeholder="e.g. previous teacher left; new teacher appointed"
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  /></label>
                  <SmallButton
                    label="Save teacher change"
                    secondary
                    onClick={() =>
                      void submit(
                        {
                          mode: "update_stream_assignment",
                          streamId: stream.id,
                          teacherAssignmentId:
                            selects[teacherKey] ?? stream.teacherAssignmentId,
                          timetableReference:
                            refs[timetableKey] ?? stream.timetableReference,
                          note: notes[changeNoteKey] ?? "",
                        },
                        "update-stream-" + stream.id,
                      )
                    }
                  />
                </details>
              )}
      {(stream.canPlan || stream.canMonitor) &&
        !["closed", "cancelled", "archived", "removed"].includes(stream.status) && (
          <details className="mt-4 rounded-2xl border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-black">
              Planning controls
            </summary>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-black">Add weekly target</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">Set what this class should learn that week. Lesson days and times are managed in Attendance & lessons.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm font-semibold text-slate-700">Week number
                  <input
                    type="number"
                    min={1}
                    max={stream.expectedWeeks}
                    value={numbers[weekKey] ?? ""}
                    onChange={(event) => setNumber(weekKey, event.target.value)}
                    placeholder="For example, 1"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold text-slate-700">Scheme reference
                  <input
                    value={refs[targetRefKey] ?? ""}
                    onChange={(event) => setRef(targetRefKey, event.target.value)}
                    placeholder="Topic or scheme reference"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">What learners should achieve
                  <input
                    value={notes[targetKey] ?? ""}
                    onChange={(event) => setNote(targetKey, event.target.value)}
                    placeholder="For example, use pronouns correctly"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                  />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold text-slate-700">Planned start date (optional)
                  <input
                    type="date"
                    value={dates[startKey] ?? ""}
                    onChange={(event) => setDate(startKey, event.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold text-slate-700">Planned end date (optional)
                  <input
                    type="date"
                    value={dates[endKey] ?? ""}
                    onChange={(event) => setDate(endKey, event.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  </label>
                </div>
                <SmallButton
                  label="Add target"
                  onClick={() =>
                    void submit(
                      {
                        mode: "add_target",
                        streamId: stream.id,
                        weekNumber: Number(numbers[weekKey] ?? 0),
                        targetReference: refs[targetRefKey] ?? "",
                        targetLabel: notes[targetKey] ?? "",
                        plannedStartDate: dates[startKey] || null,
                        plannedEndDate: dates[endKey] || null,
                      },
                      "add-target-" + stream.id,
                    )
                  }
                />
              </div>


            </div>

            {stream.canPlan && stream.status === "draft" && (
              <div className="mt-3 flex gap-2">
                <SmallButton
                  label="Approve stream"
                  onClick={() =>
                    void submit(
                      {
                        mode: "stream_action",
                        streamId: stream.id,
                        action: "approve",
                        note: "Scheme, timetable, Teacher and weekly target baseline checked.",
                      },
                      "approve-stream-" + stream.id,
                    )
                  }
                />
                <SmallButton
                  label="Cancel stream"
                  secondary
                  onClick={() =>
                    void submit(
                      {
                        mode: "stream_action",
                        streamId: stream.id,
                        action: "cancel",
                        note: "Draft stream cancelled before delivery.",
                      },
                      "cancel-stream-" + stream.id,
                    )
                  }
                />
              </div>
            )}
          </details>
        )}

      <details className="mt-3 rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Weekly targets and follow-up ({stream.targets.length})</summary><div className="mt-3 space-y-3">
        {stream.targets.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
            No weekly target loaded.
          </p>
        ) : (
          ["archived", "removed"].includes(stream.status) ? (
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              {stream.targets.length} historical weekly target(s) retained in the archive. Restore the record to resume planning.
            </div>
          ) : <RecordPagination preserveDrafts items={stream.targets} renderItem={(target) => (
            <TargetCard
              key={target.id}
              target={target}
              stream={stream}
              workspace={workspace}
              notes={notes}
              refs={refs}
              dates={dates}
              selects={selects}
              setNote={setNote}
              setRef={setRef}
              setDate={setDate}
              setSelect={setSelect}
              submit={submit}
            />
          )} />
        )}
      </div></details>

      {stream.canMonitor && !["closed", "cancelled", "archived", "removed"].includes(stream.status) && (
        <details className="mt-4 rounded-2xl border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-black">
            Record teaching observation
          </summary>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Specific strengths/evidence observed</span><textarea
            value={notes[obsStrengthKey] ?? ""}
            onChange={(event) => setNote(obsStrengthKey, event.target.value)}
            placeholder="Specific strengths/evidence observed"
            className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          /></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Required follow-up action (optional)</span><textarea
            value={notes[obsActionKey] ?? ""}
            onChange={(event) => setNote(obsActionKey, event.target.value)}
            placeholder="Required follow-up action (optional)"
            className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          /></label>
          <input
            type="date"
            value={dates[obsDueKey] ?? ""}
            onChange={(event) => setDate(obsDueKey, event.target.value)}
            className="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="mt-2">
            <SmallButton
              label="Save development observation"
              onClick={() =>
                void submit(
                  {
                    mode: "create_observation",
                    streamId: stream.id,
                    targetId: null,
                    observationType: "development",
                    strengths: notes[obsStrengthKey] ?? "",
                    improvementArea: null,
                    requiredAction: notes[obsActionKey] || null,
                    actionDueDate: dates[obsDueKey] || null,
                  },
                  "observation-" + stream.id,
                )
              }
            />
          </div>
        </details>
      )}
    </article>
  );
}

function TargetCard({
  target,
  stream,
  workspace,
  notes,
  refs,
  dates,
  selects,
  setNote,
  setRef,
  setDate,
  setSelect,
  submit,
}: {
  target: KhposOpsAcademicTarget;
  stream: KhposOpsAcademicStream;
  workspace: KhposOpsAcademicDeliveryWorkspace;
  notes: Record<string, string>;
  refs: Record<string, string>;
  dates: Record<string, string>;
  selects: Record<string, string>;
  setNote: (key: string, value: string) => void;
  setRef: (key: string, value: string) => void;
  setDate: (key: string, value: string) => void;
  setSelect: (key: string, value: string) => void;
  submit: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const noteKey = "target-note-" + target.id;
  const refKey = "target-ref-" + target.id;
  const verifyKey = "verify-note-" + target.id;
  const debtNoteKey = "debt-note-" + target.id;
  const debtDateKey = "debt-date-" + target.id;
  const debtRefKey = "debt-ref-" + target.id;
  const debtOwnerKey = "debt-owner-" + target.id;

  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-black text-slate-500">
            Week {target.weekNumber}
          </p>
          <p className="mt-1 text-sm font-black">{target.targetLabel}</p>
          <p className="mt-1 text-xs text-slate-400">{target.targetReference}</p>
        </div>
        <div className="flex gap-2">
          <Badge status={target.state} />
          <Badge status={target.verificationState} />
        </div>
      </div>

      {stream.isTeacher &&
        ["planned", "ready", "in_progress"].includes(target.state) && (
          <div className="mt-3 rounded-xl bg-brand-50 p-3">
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Preparation/delivery note or partial/missed cause</span><textarea
              value={notes[noteKey] ?? ""}
              onChange={(event) => setNote(noteKey, event.target.value)}
              placeholder="Preparation/delivery note or partial/missed cause"
              className="w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs"
            /></label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>KSI lesson / delivery evidence reference</span><input
              value={refs[refKey] ?? ""}
              onChange={(event) => setRef(refKey, event.target.value)}
              placeholder="KSI lesson / delivery evidence reference"
              className="mt-2 w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs"
            /></label>
            <div className="mt-2 flex flex-wrap gap-2">
              {target.state === "planned" && (
                <SmallButton
                  label="Mark ready"
                  onClick={() =>
                    void submit(
                      {
                        mode: "target_action",
                        targetId: target.id,
                        action: "ready",
                        note: notes[noteKey] || null,
                        reference: refs[refKey] ?? "",
                      },
                      "ready-" + target.id,
                    )
                  }
                />
              )}
              {target.state === "ready" && (
                <SmallButton
                  label="Start"
                  onClick={() =>
                    void submit(
                      {
                        mode: "target_action",
                        targetId: target.id,
                        action: "start",
                      },
                      "start-" + target.id,
                    )
                  }
                />
              )}
              {["ready", "in_progress"].includes(target.state) && (
                <SmallButton
                  label="Delivered"
                  onClick={() =>
                    void submit(
                      {
                        mode: "target_action",
                        targetId: target.id,
                        action: "delivered",
                        note: notes[noteKey] ?? "",
                        reference: refs[refKey] ?? "",
                      },
                      "delivered-" + target.id,
                    )
                  }
                />
              )}
              <SmallButton
                label="Partial"
                secondary
                onClick={() =>
                  void submit(
                    {
                      mode: "target_action",
                      targetId: target.id,
                      action: "partial",
                      note: notes[noteKey] ?? "",
                      reference: refs[refKey] || null,
                      causeCategory: "other",
                      severity: "P3",
                    },
                    "partial-" + target.id,
                  )
                }
              />
              <SmallButton
                label="Missed"
                secondary
                onClick={() =>
                  void submit(
                    {
                      mode: "target_action",
                      targetId: target.id,
                      action: "missed",
                      note: notes[noteKey] ?? "",
                      reference: refs[refKey] || null,
                      causeCategory: "other",
                      severity: "P3",
                    },
                    "missed-" + target.id,
                  )
                }
              />
            </div>
          </div>
        )}

      {stream.canMonitor &&
        target.state === "delivered" &&
        target.verificationState === "unverified" && (
          <div className="mt-3 rounded-xl bg-violet-50 p-3">
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Reasoned verification note</span><textarea
              value={notes[verifyKey] ?? ""}
              onChange={(event) => setNote(verifyKey, event.target.value)}
              placeholder="Reasoned verification note"
              className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs"
            /></label>
            <div className="mt-2 flex gap-2">
              <SmallButton
                label="Verify delivery"
                onClick={() =>
                  void submit(
                    {
                      mode: "verify_target",
                      targetId: target.id,
                      decision: "verify",
                      note: notes[verifyKey] ?? "",
                    },
                    "verify-" + target.id,
                  )
                }
              />
              <SmallButton
                label="Reject → debt"
                secondary
                onClick={() =>
                  void submit(
                    {
                      mode: "verify_target",
                      targetId: target.id,
                      decision: "reject",
                      note: notes[verifyKey] ?? "",
                      rejectionCauseCategory: "other",
                      severity: "P3",
                    },
                    "reject-" + target.id,
                  )
                }
              />
            </div>
          </div>
        )}

      {target.debt && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black text-amber-950">
              Academic debt · {readable(target.debt.debtType)}
            </p>
            <Badge status={target.debt.status} />
          </div>
          <p className="mt-1 text-xs leading-5 text-amber-900">
            {target.debt.causeNote}
          </p>

          {target.debt.status !== "closed" && (
            <>
              <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Recovery plan / completion note</span><textarea
                value={notes[debtNoteKey] ?? ""}
                onChange={(event) => setNote(debtNoteKey, event.target.value)}
                placeholder="Recovery plan / completion note"
                className="mt-2 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
              /></label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input
                  type="date"
                  value={dates[debtDateKey] ?? target.debt.recoveryDueDate ?? ""}
                  onChange={(event) => setDate(debtDateKey, event.target.value)}
                  className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                />
                <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Recovery evidence reference</span><input
                  value={refs[debtRefKey] ?? ""}
                  onChange={(event) => setRef(debtRefKey, event.target.value)}
                  placeholder="Recovery evidence reference"
                  className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                /></label>
              </div>
            </>
          )}

          <div className="mt-2 flex flex-wrap gap-2">
            {(target.debt.isOwner || stream.canMonitor) &&
              ["open", "planned"].includes(target.debt.status) && (
                <SmallButton
                  label="Plan recovery"
                  onClick={() =>
                    void submit(
                      {
                        mode: "debt_action",
                        debtId: target.debt?.id,
                        action: "plan",
                        note: notes[debtNoteKey] ?? "",
                        dueDate: dates[debtDateKey] ?? target.debt?.recoveryDueDate,
                      },
                      "debt-plan-" + target.id,
                    )
                  }
                />
              )}
            {target.debt.isOwner && target.debt.status === "planned" && (
              <SmallButton
                label="Start"
                onClick={() =>
                  void submit(
                    {
                      mode: "debt_action",
                      debtId: target.debt?.id,
                      action: "start",
                    },
                    "debt-start-" + target.id,
                  )
                }
              />
            )}
            {target.debt.isOwner &&
              ["planned", "in_progress"].includes(target.debt.status) && (
                <SmallButton
                  label="Submit evidence"
                  onClick={() =>
                    void submit(
                      {
                        mode: "debt_action",
                        debtId: target.debt?.id,
                        action: "submit_evidence",
                        note: notes[debtNoteKey] ?? "",
                        evidenceReference: refs[debtRefKey] ?? "",
                      },
                      "debt-submit-" + target.id,
                    )
                  }
                />
              )}
            {stream.canMonitor &&
              target.debt.status === "evidence_submitted" && (
                <SmallButton
                  label="Verify recovery"
                  onClick={() =>
                    void submit(
                      {
                        mode: "debt_action",
                        debtId: target.debt?.id,
                        action: "verify",
                      },
                      "debt-verify-" + target.id,
                    )
                  }
                />
              )}
          </div>

          {stream.canMonitor && target.debt.status !== "closed" && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-black text-amber-950">
                Ownership / escalation
              </summary>
              <select
                value={
                  selects[debtOwnerKey] ?? target.debt.recoveryOwnerAssignmentId
                }
                onChange={(event) =>
                  setSelect(debtOwnerKey, event.target.value)
                }
                className="mt-2 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
              >
                {workspace.teacherAssignments.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.displayName}
                  </option>
                ))}
              </select>
              <div className="mt-2 flex gap-2">
                <SmallButton
                  label="Reassign recovery"
                  secondary
                  onClick={() =>
                    void submit(
                      {
                        mode: "reassign_debt",
                        debtId: target.debt?.id,
                        recoveryOwnerAssignmentId:
                          selects[debtOwnerKey] ??
                          target.debt?.recoveryOwnerAssignmentId,
                        note:
                          notes[debtNoteKey] ??
                          "Recovery ownership changed by academic monitoring authority.",
                      },
                      "debt-reassign-" + target.id,
                    )
                  }
                />
                <SmallButton
                  label="Escalate P2"
                  secondary
                  onClick={() =>
                    void submit(
                      {
                        mode: "escalate_debt",
                        debtId: target.debt?.id,
                        severity: "P2",
                        reason:
                          notes[debtNoteKey] ??
                          "Academic debt requires leadership visibility.",
                      },
                      "debt-escalate-" + target.id,
                    )
                  }
                />
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
