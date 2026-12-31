"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";
import { ParentFeedbackSync } from "./ParentFeedbackSync";

import { plainLabel } from "@/lib/khpos/plain-language";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RecordQueueTabs, useRecordQueue } from "./RecordQueue";
import { RecordQueueSearchControls, useRecordSearch } from "./RecordQueueSearch";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { ParentCase, ParentWorkspace, FamilyDirectory } from "@/lib/khpos/ops/parents";

const categories = ["academic", "culture", "fees", "admission", "general"];
const channels = ["in_person", "phone", "whatsapp", "email", "other"];
const label = (value: string) => plainLabel(value);
const openStatuses = ["acknowledged", "in_action", "escalated"];

export function ParentPartnershipWorkspace({ organisationId }: { organisationId: string }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [data, setData] = useState<ParentWorkspace | null>(null);
  const [directory, setDirectory] = useState<FamilyDirectory | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const set = (key: string, value: string) => setFields((previous) => ({ ...previous, [key]: value, ...(key === "campus" ? { learner: "", parentId: "", owner: "" } : key === "learner" ? { parentId: "" } : {}) }));

  useEffect(() => {
    if (!supabase) { setError("KHP-OS sign-in is temporarily unavailable."); return; }
    let active = true;
    void supabase.auth.getSession().then(async ({ data: session }) => {
      if (!session.session?.access_token) { if (active) setError("Sign in to continue."); return; }
      try {
        const response = await fetch(`/api/khpos/ops/parents/${organisationId}`, { headers: { Authorization: `Bearer ${session.session.access_token}` }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Parent Partnership could not be loaded.");
        if (active) { setData(result.parents); setDirectory(result.directory); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Parent Partnership could not be loaded."); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load school records. Check your connection and retry.");
    });
    return () => { active = false; };
  }, [organisationId, supabase]);

  async function act(mode: string, input: Record<string, unknown>) {
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session?.access_token) throw new Error("Sign in to continue.");
      const response = await fetch(`/api/khpos/ops/parents/${organisationId}`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session.access_token}` }, body: JSON.stringify({ mode, ...input }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Parent case action failed.");
      setData(result.parents); setDirectory(result.directory); setFields({}); setNotice("Parent partnership record saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Parent case action failed."); }
    finally { setBusy(false); }
  }
  const input = (key: string, title: string, type = "text") => <label className="block text-sm font-medium text-slate-700">{title}<input type={type} value={fields[key] || ""} onChange={(event) => set(key, event.target.value)} className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950" /></label>;
  const notes = (key: string, title: string) => <label className="block text-sm font-medium text-slate-700">{title}<textarea rows={2} value={fields[key] || ""} onChange={(event) => set(key, event.target.value)} className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950" /></label>;
  const select = (key: string, title: string, options: { value: string; title: string }[]) => <label className="block text-sm font-medium text-slate-700">{title}<select value={fields[key] || ""} onChange={(event) => set(key, event.target.value)} className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950"><option value="">Choose…</option>{options.map((option) => <option key={option.value} value={option.value}>{option.title}</option>)}</select></label>;
  const button = (title: string, action: () => void, disabled = false) => <button type="button" disabled={busy || disabled} onClick={action} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-brand-800 disabled:opacity-50">{busy ? "Saving…" : title}</button>;
  const channelOptions = channels.map((value) => ({ value, title: label(value) }));
  const cases = data?.cases || [];
  const caseQueue = useRecordQueue(cases, (item) => item.status === "closed");
  const caseSearch = useRecordSearch(
    caseQueue.visibleItems,
    (item) => [item.parentReference, item.category, item.summary, item.status, item.dueDate, data?.campuses.find((campus) => campus.id === item.campusId)?.name ?? ""].join(" "),
    (item) => item.parentReference,
    (item) => item.dueDate,
  );
  const parentOptions = (directory?.parents ?? []).filter(p => p.active && p.campusId === fields.campus && (!fields.learner || p.links.some(link => link.learnerId === fields.learner)));
  const selectedParent = parentOptions.find(p => p.id === fields.parentId);
  const openCount = cases.filter((item) => item.status !== "closed").length;
  const overdueCount = cases.filter((item) => item.status !== "closed" && item.dueDate < new Date().toISOString().slice(0, 10)).length;

  function communication(item: ParentCase, mode: "acknowledge" | "communication" | "respond") {
    const prefix = `${mode}-${item.id}`;
    return <div className="grid gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-3">
      <div className="md:col-span-3 font-semibold">{mode === "acknowledge" ? "Record acknowledgement delivered" : mode === "respond" ? "Submit response delivered to parent" : "Log parent communication"}</div>
      {select(`${prefix}-channel`, "Delivery channel", channelOptions)}
      {input(`${prefix}-evidence`, "Delivery evidence or source reference")}
      {notes(`${prefix}-note`, "What was communicated?")}
      <div className="md:col-span-3">{button(mode === "acknowledge" ? "Acknowledge" : mode === "respond" ? "Submit response" : "Log communication", () => void act(mode, { caseId: item.id, channel: fields[`${prefix}-channel`], evidenceReference: fields[`${prefix}-evidence`], note: fields[`${prefix}-note`] }), !fields[`${prefix}-channel`] || !fields[`${prefix}-evidence`]?.trim() || !fields[`${prefix}-note`]?.trim())}</div>
    </div>;
  }
  function noteAction(item: ParentCase, mode: "action" | "escalate" | "return" | "close", title: string) {
    const key = `${mode}-${item.id}`;
    return <div className="space-y-2 rounded-lg bg-slate-50 p-3">{notes(key, title)}{button(mode === "action" ? "Log action" : mode === "escalate" ? "Send to the school leader" : mode === "return" ? "Return for more work" : "Verify and close", () => void act(mode, { caseId: item.id, note: fields[key] }), !fields[key]?.trim())}</div>;
  }

  return <main className="khpos-interface-page mx-auto max-w-7xl space-y-6 px-4 py-6 text-slate-950 sm:px-6 sm:py-8">
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
    <header className="khpos-interface-card space-y-2 p-5 sm:p-7"><p className="text-xs font-black uppercase tracking-[0.14em] text-brand-700">School operations</p><h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Parent Partnership</h1><p className="mt-2 text-slate-600">Receive concerns, assign a campus owner, record what parents actually received, and verify resolution.</p><p className="mt-2 font-semibold text-rose-800">If a child may be unsafe, use the <Link href={`/khpos/${organisationId}/safeguarding`} className="underline">protected safeguarding pathway</Link> immediately. Keep disclosure details out of this workspace.</p></header>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
    {!data && !error && <LoadingScreen />}
    {data && <><ParentFeedbackSync key={organisationId} organisationId={organisationId} campuses={data.campuses} /><div className="flex flex-wrap gap-3 text-sm font-semibold"><span className="rounded-lg bg-slate-100 px-3 py-2">{openCount} open</span><span className={`rounded-lg px-3 py-2 ${overdueCount ? "bg-rose-50 text-rose-800" : "bg-slate-100"}`}>{overdueCount} overdue</span></div>
      <details className="khpos-interface-card group p-4 sm:p-6"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-lg font-extrabold text-slate-950">Record a parent concern <span aria-hidden="true" className="text-brand-700 group-open:rotate-45">+</span></summary><p className="text-sm text-slate-600">Choose a registered parent from the directory. For an unregistered caller, use a temporary reference without phone numbers or private safeguarding details.</p><div className="grid gap-3 md:grid-cols-3">
        {select("campus", "Campus", data.campuses.map((campus) => ({ value: campus.id, title: campus.name })))}
        {select("category", "Category", categories.map((value) => ({ value, title: label(value) })))}
        {select("channel", "How the concern arrived", channelOptions)}
        {fields.campus && !data.learners.some(learner => learner.campusId === fields.campus) && <p className="text-sm md:col-span-3">No learners are available for this campus. You can log a parent concern without a learner, or ask the learner support lead to <Link className="underline" href={`/khpos/${organisationId}/learner-progress#add-learner`}>add the learner</Link>.</p>}
        {fields.campus && !data.assignments.some(assignment => assignment.campusId === fields.campus || assignment.campusId === null) && <p className="text-sm md:col-span-3">Ask your school leader to assign a campus leader before recording a concern here.</p>}
        {select("learner", "Learner (optional)", data.learners.filter((learner) => learner.campusId === fields.campus).map((learner) => ({ value: learner.id, title: `${learner.name} · ${learner.classLabel}` })))}
        {select("parentId", "Registered parent / guardian", [...parentOptions.map(p => ({ value: p.id, title: p.name })), { value: "unregistered", title: "Unregistered caller (temporary reference)" }])}
        {fields.parentId === "unregistered" && input("parentReference", "Temporary parent reference")}
        {fields.campus && !parentOptions.length && <p className="text-sm">No matching parent records. <Link href={`/khpos/${organisationId}/parents?view=directory`} className="underline">Open Parent Directory</Link>.</p>}
        {select("owner", "Campus leader responsible", data.assignments.filter((assignment) => assignment.campusId === fields.campus || assignment.campusId === null).map((assignment) => ({ value: assignment.id, title: `${assignment.title}${assignment.isMine ? " (me)" : ""}` })))}
        {input("due", "Response due", "date")}
        <div className="md:col-span-2">{notes("summary", "Concern summary")}</div>
      </div>{button("Record concern", () => void act("record", { campusId: fields.campus, category: fields.category, channel: fields.channel, parentReference: selectedParent ? "registry:" + selectedParent.id : fields.parentReference, learnerId: fields.learner || null, ownerAssignmentId: fields.owner, dueDate: fields.due, summary: fields.summary }), !fields.campus || !fields.category || !fields.channel || !(selectedParent || (fields.parentId === "unregistered" && fields.parentReference?.trim())) || !fields.owner || !fields.due || !fields.summary?.trim())}</details>
      <RecordQueueTabs view={caseQueue.view} setView={caseQueue.setView} activeCount={caseQueue.activeCount} historyCount={caseQueue.historyCount} />
        <RecordQueueSearchControls query={caseSearch.query} setQuery={caseSearch.setQuery} sort={caseSearch.sort} setSort={caseSearch.setSort} shown={caseSearch.visibleItems.length} total={caseQueue.visibleItems.length} placeholder="Search parent reference, category or concern" />
      {caseSearch.visibleItems.length === 0 && <p className="rounded-xl border border-slate-200 p-4 text-slate-600">{caseSearch.query.trim() ? "No parent concerns match this search." : "No parent concerns recorded for your campuses yet."}</p>}
      {<RecordPagination items={caseSearch.visibleItems} renderItem={(item) => <section key={item.id} className="khpos-interface-card space-y-3 p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-lg font-bold">{item.parentReference} · {label(item.category)}</h2><span className={`rounded-lg px-2 py-1 text-sm font-bold ${item.status !== "closed" && item.dueDate < new Date().toISOString().slice(0, 10) ? "bg-rose-50 text-rose-800" : "bg-slate-100"}`}>{label(item.status)} · Due {item.dueDate}</span></div>
        <p>{item.summary}</p><p className="text-sm text-slate-600">{data.campuses.find((campus) => campus.id === item.campusId)?.name} · {data.learners.find((learner) => learner.id === item.learnerId)?.name || "No learner linked"} · Owner: {data.assignments.find((assignment) => assignment.id === item.ownerAssignmentId)?.title || "Assigned leader"}</p>
        {item.escalationReason && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Escalated: {item.escalationReason}</p>}
        {item.responseSummary && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">Response: {item.responseSummary} · Evidence: {item.responseEvidence}</p>}
        {item.closureNote && <p className="text-sm text-slate-600">Verified closure: {item.closureNote}</p>}
        {item.canManage && item.status === "new" && communication(item, "acknowledge")}
        {item.canManage && openStatuses.includes(item.status) && <div className="grid gap-3 lg:grid-cols-2">{noteAction(item, "action", "Action taken or assigned")}{communication(item, "communication")}{noteAction(item, "escalate", "Reason for escalation and next step")}</div>}
        {item.isOwner && openStatuses.includes(item.status) && communication(item, "respond")}
        {item.canManage && item.status === "responded" && <div className="grid gap-3 lg:grid-cols-2">{noteAction(item, "return", "What still needs to be resolved?")}{(!item.escalationReason || item.isGuardian) && noteAction(item, "close", "Independent verification and closure note")}</div>}
        <details className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Activity history ({item.events.length})</summary><ol className="mt-3 space-y-2 text-sm">{item.events.map((event) => <li key={event.id} className="border-t border-slate-100 pt-2"><strong className="capitalize">{label(event.type)}</strong> · {new Date(event.createdAt).toLocaleString()} {event.channel ? `· ${label(event.channel)}` : ""}<p>{event.note}</p>{event.evidenceReference && <p className="text-slate-600">Evidence: {event.evidenceReference}</p>}</li>)}</ol></details>
      </section>} />}
    </>}
  </main>;
}
