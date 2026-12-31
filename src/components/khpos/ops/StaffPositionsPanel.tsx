"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { ActionFeedback } from "./ActionFeedback";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PositionLifecycleControls } from "./PositionLifecycleControls";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { SchoolPositions, PendingRoleApproval } from "@/lib/khpos/ops/positions";
import type { KhposOpsPeopleWorkspace } from "@/lib/khpos/ops/people";

export function StaffPositionsPanel({ organisationId, people, selectedStaffId, onSelectedStaffIdChange, onPositionsChanged }: {
  organisationId: string; people?: KhposOpsPeopleWorkspace;
  selectedStaffId?: string; onSelectedStaffIdChange?: (staffId: string) => void;
  onPositionsChanged?: () => void;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [refresh, setRefresh] = useState(0);
  const [ownStaffId, setOwnStaffId] = useState("");
  const staffId = people ? (selectedStaffId ?? "") : ownStaffId;
  const setStaffId = (value: string) => {
    if (people) onSelectedStaffIdChange?.(value);
    else setOwnStaffId(value);
  };
  const [positions, setPositions] = useState<SchoolPositions | null>(null);
  const [approvalQueue, setApprovalQueue] = useState<PendingRoleApproval[]>([]);
  const [approvalQueueError, setApprovalQueueError] = useState("");
  const [selectedApprovalId, setSelectedApprovalId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [roleId, setRoleId] = useState("");
  const [campusId, setCampusId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingAcceptance, setEditingAcceptance] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [actionFeedback, setActionFeedback] = useState<Record<string, { error: boolean; message: string }>>({});
  const endpoint = `/api/khpos/ops/positions/${organisationId}`;
  const staff = people?.items.filter((item) => item.status === "active" && item.accountLinked) ?? [];
  const roles = people?.roles.filter((role) => ["SCHOOL_GUARDIAN", "ACADEMIC_INSPECTOR", "SKILL_INSPECTOR", "FINANCE_ADMIN_OFFICER", "SCHOOL_CARE_OPERATIONS_OFFICER", "SECTIONAL_PROMOTER", "TEACHER", "SKILLS_FACILITATOR"].includes(role.code) && (role.code !== "SCHOOL_GUARDIAN" || positions?.canAppointGuardian)) ?? [];

  useEffect(() => {
    let active = true;
    if (!people) return;
    void (async () => {
      if (!supabase) throw new Error("Sign in to review role approvals.");
      const {data} = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in to review role approvals.");
      const response = await fetch(endpoint + "?queue=1", {
        headers: {Authorization: "Bearer " + data.session.access_token}, cache: "no-store"
      });
      const body = await response.json() as {ok?:boolean;approvals?:{items:PendingRoleApproval[]};error?:string};
      if (!response.ok || !body.ok || !body.approvals) throw new Error(body.error ?? "Role approval queue is unavailable.");
      if (active) {setApprovalQueue(body.approvals.items);setApprovalQueueError("");}
    })().catch((cause) => {if (active) setApprovalQueueError(cause instanceof Error ? cause.message : "Approval queue is unavailable.");});
    return () => {active = false;};
  }, [endpoint, people, refresh, supabase]);

  useEffect(() => {
    let active = true;
    if (people && !staffId) return;
    void (async () => {
      if (!supabase) throw new Error("Sign in to view positions.");
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in to view positions.");
      const response = await fetch(`${endpoint}${staffId ? `?staffId=${staffId}` : ""}`, {
        headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error ?? "Positions could not be loaded.");
      if (active) { setPositions(body.positions); setError(""); }
    })().catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Positions could not be loaded."); });
    return () => { active = false; };
  }, [endpoint, staffId, supabase, people, refresh]);

  useEffect(() => {
    if (!selectedApprovalId || !positions?.appointments.some((appointment) => appointment.id === selectedApprovalId)) return;
    document.getElementById("position-approval-" + selectedApprovalId)?.scrollIntoView({behavior:"smooth",block:"start"});
  }, [positions,selectedApprovalId]);

  async function act(mode: string, input: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    const positionId = typeof input.positionId === "string" ? input.positionId : null;
    if (positionId) setActionFeedback(current => ({...current, [positionId]: {error: false, message: "Saving…"}}));
    try {
      if (!supabase) throw new Error("Sign in to continue.");
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in to continue.");
      const response = await fetch(endpoint, {
        method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ mode, ...(staffId ? { staffId } : {}), ...input }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error ?? "The position could not be updated.");
      setPositions(body.positions);
      if (people && (mode.startsWith("assignment_") || mode === "activate" || mode === "end" || mode === "propose")) setRefresh((value) => value + 1);
      onPositionsChanged?.();
      if (positionId) setActionFeedback(current => ({...current, [positionId]: {error: false, message: mode === "activate" ? "Additional position activated." : mode === "end" ? "Additional position ended." : "Changes saved."}}));
      if (mode === "acknowledge") {
        setEditingAcceptance(null);
        setNotes((current) => ({ ...current, [String(input.positionId)]: "" }));
        setNotice("Your position responsibilities have been accepted and recorded. A leader must separately approve activation after every required policy and guided practice are complete.");
      } else if (mode === "policy_acknowledge") {
        setNotice("Policy acknowledgement recorded. Review the remaining readiness requirements below.");
      } else if (mode === "activate") {
        setNotice("Additional position activated.");
      } else {
        setNotice("Position details updated.");
      }
      return null;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The position could not be updated.";
      setError(message);
      if (positionId) setActionFeedback(current => ({...current, [positionId]: {error: true, message}}));
      return message;
    }
    finally { setBusy(false); }
  }

  function managePosition(position: SchoolPositions["appointments"][number]) {
    if (busy) return;
    const pending = position.status === "pending";
    const note = notes[position.id]?.trim() ?? "";
    const minimum = pending ? 20 : 10;
    let message = "";
    if (pending && position.blockers.length > 0) {
      message = `Activation is waiting for: ${position.blockers.join("; ")}. Refresh readiness after these requirements are completed.`;
    } else if (note.length < minimum) {
      message = `Write ${pending ? "an independent readiness review" : "a reason for ending this position"} of at least ${minimum} characters. You have entered ${note.length}.`;
    }
    if (message) {
      setActionFeedback(current => ({...current, [position.id]: {error: true, message}}));
      if (!pending || position.blockers.length === 0) document.getElementById(`position-review-${position.id}`)?.focus();
      return;
    }
    void act(pending ? "activate" : "end", {positionId: position.id, note});
  }

  const field = "w-full rounded-xl border border-slate-300 bg-white p-3 text-sm";
  return <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5" aria-busy={busy}>
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={notice ?? ""} onDismiss={() => { setError(""); setNotice(""); }} />
    <div><h2 className="text-lg font-bold">{people ? "Staff positions · assignment controls" : "My positions"}</h2>
      <p className="mt-1 text-sm text-slate-600">One staff profile can hold several positions. Active and pending additional roles appear on that person's Staff profile below. Use these controls only to propose, review, activate or end an assignment. The staff member accepts a new position and its policies in their own account; a different authorised leader then activates it.</p></div>
    {people && <div className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50 p-4">
      <h3 className="text-base font-black text-brand-950">Pending Role Approvals ({approvalQueue.length})</h3>
      <p className="text-sm text-brand-900">Choose an appointment below to review it and activate it when all requirements are complete. The staff member cannot activate their own additional role.</p>
      {approvalQueueError && <p role="alert" className="text-sm font-semibold text-rose-800">{approvalQueueError}</p>}
      {approvalQueue.length === 0 && !approvalQueueError && <p className="text-sm text-brand-800">No extra positions are waiting for your approval.</p>}
      {<RecordPagination items={approvalQueue} renderItem={(item) => <div key={item.positionId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-white p-3 text-sm">
        <div><p className="font-black text-slate-950">{item.staffName} · {item.roleTitle}</p>
          <p className="text-xs text-slate-600">{item.campusName}{item.unitName ? " · " + item.unitName : ""}</p>
          <p className={item.ready ? "mt-1 font-bold text-emerald-800" : "mt-1 font-bold text-amber-800"}>
            {item.ready ? "Ready for leadership activation" : item.accepted ? "Accepted · " + item.blockers.length + " requirement(s) remaining" : "Awaiting staff acceptance"}
          </p>
          {!item.ready && <p className="mt-1 text-xs text-slate-600">{item.blockers.slice(0, 2).join(" · ")}</p>}
        </div>
        <button type="button" disabled={busy} onClick={() => {
          setSelectedApprovalId(item.positionId);
          setStaffId(item.staffId); setPositions(null); setError("");
          setRefresh(value => value + 1);
        }} className="min-h-12 touch-manipulation rounded-xl bg-brand-700 px-4 py-3 font-bold text-white disabled:opacity-40">
          {item.ready ? "Review and activate" : "View requirements"}
        </button>
      </div>} />}
    </div>}
    {people && <label className="block text-sm font-semibold">Staff member<select className={`${field} mt-2`} value={staffId} disabled={busy} onChange={(event) => { setStaffId(event.target.value); setPositions(null); setError(""); }}><option value="">Choose an active staff member</option>{staff.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>}
    <button disabled={busy || !!people && !staffId} className="rounded-lg border px-3 py-2 text-sm" onClick={() => setRefresh((value) => value + 1)}>Refresh readiness</button>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{notice}</p>}
    {positions && <>
      {positions.assignments && <PositionLifecycleControls key={staffId || positions.staffId} assignments={positions.assignments} staffId={positions.staffId} busy={busy} onAction={act} />}
      {!people && <ul className="space-y-2">{positions.activePositions.map((position) => <li key={position.assignmentId} className="rounded-xl bg-slate-50 p-3 text-sm"><strong>{position.title}</strong>{position.primary ? " · Primary appointment" : " · Additional position"}<p>{[position.campusName, position.unitName].filter(Boolean).join(" · ") || "School-wide"}</p>{position.reportsTo && <p className="text-slate-600">Reports to {position.reportsTo}</p>}</li>)}</ul>}
      {people && positions.canManage && <form className="space-y-3 border-t pt-4" onSubmit={(event) => { event.preventDefault(); void act("propose", { roleId, campusId, unitId: unitId || null }); }}>
        <h3 className="font-semibold">Add a position</h3>
        <label className="block text-sm">Position<select required className={field} value={roleId} onChange={(event) => setRoleId(event.target.value)}><option value="">Choose a position</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.title}</option>)}</select></label>
        <label className="block text-sm">Campus<select required className={field} value={campusId} onChange={(event) => { setCampusId(event.target.value); setUnitId(""); }}><option value="">Choose a campus</option>{people.campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select></label>
        <label className="block text-sm">Section or programme<select required={roles.find(role=>role.id===roleId)?.code==="SECTIONAL_PROMOTER"} className={field} value={unitId} onChange={(event) => setUnitId(event.target.value)}><option value="">{roles.find(role=>role.id===roleId)?.code==="SECTIONAL_PROMOTER"?"Choose a specific section":"Entire campus"}</option>{people.units.filter((unit) => !unit.campusId || unit.campusId === campusId).map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
        <button disabled={busy} className="rounded-xl bg-brand-700 px-4 py-2 font-semibold text-white">Propose additional position</button>
      </form>}
      <div id="role-position-approval-detail" className="scroll-mt-8">
      {<RecordPagination preserveDrafts items={positions.appointments.filter((position) => position.status === "pending")} renderItem={(position) => <article key={position.id} id={"position-approval-" + position.id} className="scroll-mt-40 xl:scroll-mt-8 space-y-3 rounded-2xl border border-slate-200 p-4">
        <h3 className="font-semibold">{position.title} · {position.status === "pending"
          ? position.acknowledged
            ? position.blockers.length === 0 ? "Awaiting leadership activation" : "Accepted · awaiting readiness completion"
            : "Awaiting staff acceptance"
          : position.status}</h3>
        {position.status === "pending" && <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-bold text-slate-900">Position readiness</p>
          <p className={position.acknowledged ? "mt-1 font-semibold text-emerald-800" : "mt-1 font-semibold text-amber-800"}>
            {position.acknowledged ? "Responsibilities accepted ✓" : "Responsibilities not yet accepted"}
          </p>
          <p className="mt-1 text-slate-700">
            {position.blockers.length === 0
              ? "All recorded readiness requirements are complete. An authorised leader can now perform the independent review and activate this position."
              : position.acknowledged
                ? "Your acceptance is saved. Finish the remaining requirements listed below; repeating acceptance will not resolve them."
                : "Read and accept your position responsibilities. Also complete all required policies and guided practice."}
          </p>
          <p className="mt-1 text-xs text-slate-600">Acceptance does not itself activate the additional position.</p>
        </div>}{position.status === "pending" && <p className="text-sm text-slate-600">{position.canAcknowledge ? "This is your additional position. Read and acknowledge each required policy, accept the charter, and complete shared guided practice. A school leader activates the position afterward." : position.canManage ? "Waiting for the staff member to complete their own onboarding. Policy acknowledgements and charter acceptance cannot be completed on their behalf." : "This position is awaiting onboarding."}</p>}<p className="text-sm">{position.campusName}{position.unitName ? ` · ${position.unitName}` : ""}</p>
        {position.status === "pending" && <><p className="text-sm">{position.charter.mission}</p><ul className="list-disc space-y-1 pl-5 text-sm">{position.charter.responsibilities?.map((duty) => <li key={duty}>{duty}</li>)}</ul>
          {!!position.charter.decisionRights?.length && <div className="text-sm"><strong>Decisions you may make</strong><ul className="list-disc pl-5">{position.charter.decisionRights.map((right) => <li key={right}>{right}</li>)}</ul></div>}
          {!!position.charter.escalation?.length && <div className="text-sm"><strong>When to ask for help</strong><ul className="list-disc pl-5">{position.charter.escalation.map((rule) => <li key={rule}>{rule}</li>)}</ul></div>}
          {position.requiredPolicies.map((policy) => <div key={policy.code} className="flex flex-wrap items-center gap-3 text-sm"><Link className="font-semibold text-brand-700 underline" href={`/khpos/${organisationId}/library?tab=policies&q=${encodeURIComponent(policy.code)}`}>Read {policy.name ?? policy.code}</Link><span>{policy.acknowledged ? "Acknowledged" : policy.published ? "Acknowledgement needed" : "Awaiting publication"}</span>{position.canAcknowledge && policy.versionId && !policy.acknowledged && <button disabled={busy} className="rounded-lg border px-3 py-2" onClick={() => void act("policy_acknowledge", { versionId: policy.versionId })}>I have read and understood this policy</button>}</div>)}
          {position.blockers.length > 0 && <div className="text-sm text-amber-900"><strong>Needed before activation</strong><ul className="list-disc pl-5">{position.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>{position.canAcknowledge ? <Link className="underline" href={`/khpos/${organisationId}/onboarding`}>Open My getting started for shared practice</Link> : <p className="mt-2">Ask the staff member to open <strong>My getting started → My positions</strong> in their own account to resolve these requirements. Refresh readiness after they finish.</p>}</div>}
        </>}
        {(position.canAcknowledge || position.canManage) && position.status !== "ended" && <>
          {(!position.canAcknowledge || !position.acknowledged || editingAcceptance === position.id) && <label className="block text-sm">{position.canAcknowledge ? "How will you fulfil these responsibilities?" : position.status === "pending" ? "Independent readiness review" : "Reason for ending this additional position"}<textarea id={`position-review-${position.id}`} aria-describedby={position.canManage ? `position-review-guidance-${position.id} position-action-feedback-${position.id}` : undefined} aria-invalid={actionFeedback[position.id]?.error || undefined} className={`${field} mt-1`} value={notes[position.id] ?? ""} maxLength={2000} onChange={(event) => setNotes((current) => ({ ...current, [position.id]: event.target.value }))} /></label>}
          {position.canAcknowledge && (position.acknowledged && editingAcceptance !== position.id
            ? <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">Acceptance already recorded</span>
                <button type="button" disabled={busy} className="rounded-xl border border-brand-300 px-4 py-2 text-sm font-semibold text-brand-800"
                  onClick={() => setEditingAcceptance(position.id)}>Revise acceptance statement</button>
              </div>
            : <div className="space-y-2">
                <p className="text-xs text-slate-600">Write at least 20 characters about how you will carry out this responsibility. This is separate from acknowledging school policies.</p>
                <button type="button" disabled={busy || (notes[position.id]?.trim().length ?? 0) < 20}
                  className="rounded-xl bg-brand-700 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => void act("acknowledge", { positionId: position.id, note: notes[position.id] })}>
                  {position.acknowledged ? "Save revised acceptance" : "Accept responsibilities"}
                </button>
                {position.acknowledged && <button type="button" disabled={busy}
                  className="ml-2 rounded-xl border px-4 py-2 text-sm font-semibold"
                  onClick={() => { setEditingAcceptance(null); setNotes((current) => ({ ...current, [position.id]: "" })); }}>Cancel revision</button>}
              </div>)}
          {position.canManage && <div className="space-y-2">
            <p id={`position-review-guidance-${position.id}`} className="text-sm text-slate-600">
              {position.status === "pending" ? "Record what you independently checked before activation." : "Record the handover or withdrawal reason."} At least {position.status === "pending" ? 20 : 10} characters required · {notes[position.id]?.trim().length ?? 0}/2000 entered.
            </p>
            <button type="button" disabled={busy} aria-describedby={`position-review-guidance-${position.id} position-action-feedback-${position.id}`}
              className="min-h-12 w-full touch-manipulation rounded-xl border border-brand-700 bg-brand-50 px-4 py-3 font-semibold text-brand-800 disabled:cursor-wait disabled:opacity-50 sm:w-auto"
              onClick={() => managePosition(position)}>
              {busy ? "Saving…" : position.status === "pending" ? "Confirm readiness and activate" : "End additional position"}
            </button>
            <p id={`position-action-feedback-${position.id}`} role={actionFeedback[position.id]?.error ? "alert" : "status"}
              className={actionFeedback[position.id]?.error ? "rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800" : "text-sm font-semibold text-emerald-800"}>
              {actionFeedback[position.id]?.message}
            </p>
          </div>}
        </>}
      </article>} />}
      </div>
      {positions.appointments.some((position) => position.status === "ended") && <details className="rounded-xl border p-3 text-sm"><summary className="cursor-pointer font-semibold">Past positions</summary><ul className="mt-2 space-y-2">{<RecordPagination items={positions.appointments.filter((position) => position.status === "ended")} list="list" renderItem={(position) => <li key={position.id}>{position.title} · {position.campusName}{position.unitName ? ` · ${position.unitName}` : ""}</li>} />}</ul></details>}
      {!positions.activePositions.length && !positions.appointments.length && <p className="text-sm text-slate-600">No positions have been recorded yet.</p>}
    </>}
  </section>;
}
