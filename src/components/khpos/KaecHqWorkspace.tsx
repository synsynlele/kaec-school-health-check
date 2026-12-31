"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { actionDestination, focusActionDestination } from "@/components/khpos/actionDestination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ops/ActionFeedback";
import { HqReferenceCard, isHqReferenceRecord } from "./HqReferenceCard";
import { HqCashReview } from "./HqCashReview";
import { HqCampusFinanceSummary } from "./HqCampusFinanceSummary";
import { HqCapitalDesk } from "./HqCapitalDesk";
import { HqCompoundingDesk } from "./HqCompoundingDesk";
import { useActiveNavScroll } from "./useActiveNavScroll";

import Link from "next/link";
import { KaecHqEntrance, KaecHqMark } from "@/components/khpos/KaecHqEntrance";
import { WorkspaceSwitchLink } from "@/components/khpos/WorkspaceSwitchLink";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BookOpen, BriefcaseBusiness, CalendarClock, CheckCircle2, CircleAlert,
  ClipboardCheck, FolderKanban, LayoutDashboard, LockKeyhole,
  Plus, RefreshCw, ShieldCheck, Users, Wallet, LogOut, type LucideIcon,
} from "lucide-react";
import { getHqAuthenticator } from "@/lib/khpos/hq-mfa-setup";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { HqDataModule, HqModule, HqRecord, HqSnapshot } from "@/lib/khpos/hq";
import type { SchoolDeskSnapshot } from "@/lib/khpos/hq-schools";
import type { HqReportingDesk } from "@/lib/khpos/hq-reports";

const areas: { id: HqModule; label: string; subtitle: string; icon: LucideIcon }[] = [
  { id: "command", label: "HQ overview", subtitle: "Decisions, risks and deadlines", icon: LayoutDashboard },
  { id: "governance", label: "Governance & Playbooks", subtitle: "Company constitution and controlled ways of working", icon: BookOpen },
  { id: "people", label: "People & Roles", subtitle: "Accountability, appointments and succession", icon: Users },
  { id: "work", label: "Work & Execution", subtitle: "Assigned work, reports and approvals", icon: ClipboardCheck },
  { id: "partnerships", label: "Partnerships", subtitle: "School agreements and KAEC supervision", icon: BriefcaseBusiness },
  { id: "products", label: "Products & Projects", subtitle: "Product delivery and release decisions", icon: FolderKanban },
  { id: "finance", label: "Finance", subtitle: "Budgets, obligations and approval evidence", icon: Wallet },
];
const types: Record<HqDataModule, string[]> = {
  governance: ["constitution", "policy", "playbook", "authority", "process", "decision"],
  people: ["appointment", "responsibility", "handover", "leave", "succession", "policy", "playbook", "process", "sop"],
  work: ["task", "recurring_obligation", "report", "approval", "meeting_action", "policy", "playbook", "process", "sop"],
  partnerships: ["prospect", "agreement", "onboarding", "supervision", "renewal", "policy", "playbook", "process", "sop"],
  products: ["roadmap", "milestone", "release", "incident", "project", "policy", "playbook", "process", "sop"],
  finance: ["budget", "invoice", "expense", "income", "obligation", "policy", "playbook", "process", "sop"],
};
const roleNames: Record<string, string> = {
  vision_custodian: "Vision Custodian",
  system_steward: "System Steward",
  alliance_catalyst: "Alliance Catalyst",
  product_architect: "Product Architect",
  movement_curator: "Movement Curator",
  finance_steward: "Finance Steward",
  team_member: "Team Member",
  school_pathfinder: "School Pathfinder",
};
type FormFields = {
  title: string; description: string; record_type: string; status: string;
  priority: string; owner_user_id: string; backup_user_id: string;
  due_on: string; cadence: string; amount: string; currency: string; evidence_note: string;
};
const clsInput = "w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 outline-offset-2 focus-visible:outline-2 focus-visible:outline-emerald-600";
const clsLabel = "block space-y-1.5 text-xs font-bold text-slate-600";
const pretty = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
function isDataModule(value: HqModule): value is HqDataModule { return value !== "command"; }
function newForm(module: HqDataModule, viewer: string): FormFields {
  return { title: "", description: "", record_type: types[module][0], status: "draft",
    priority: "normal", owner_user_id: viewer, backup_user_id: "", due_on: "",
    cadence: "once", amount: "", currency: "NGN", evidence_note: "" };
}
function recordForm(record: HqRecord): FormFields {
  return { title: record.title, description: record.description, record_type: record.record_type,
    status: record.status, priority: record.priority, owner_user_id: record.owner_user_id ?? "",
    backup_user_id: record.backup_user_id ?? "", due_on: record.due_on ?? "",
    cadence: record.cadence, amount: record.amount?.toString() ?? "", currency: record.currency, evidence_note: record.evidence_note ?? "" };
}
function dateOnly(value: string | null) { return value ? value.slice(0, 10) : "No date"; }
const templates: Record<string, string> = {
  report: "Reporting period:\nProgress achieved:\nEvidence and outcomes:\nRisks or blockers:\nDecisions required:\nNext actions and owner:",
  supervision: "Partner school and visit date:\nKHP-OS usage and adoption:\nLeadership observations:\nAgreed corrective actions:\nResponsible person and next check-in:",
  onboarding: "School and agreement reference:\nCurrent activation stage:\nAssigned KAEC lead:\nOpen requirements:\nNext meeting or handover:",
  release: "Product and version:\nChange summary:\nTesting and evidence:\nKnown issues and rollback:\nIndependent approval required:",
  budget: "Period and cost centre:\nPurpose and allocation:\nSupporting breakdown:\nApproval authority:\nDecision reference:",
  decision: "Issue or opportunity:\nOptions considered:\nDecision and rationale:\nAccountable owner:\nReview date:",
};
function canEditVisibleRecord(record: HqRecord, role: string, userId: string) {
  if (role === "vision_custodian" || (role === "system_steward" && record.module !== "finance")) return true;
  if (role === "finance_steward" && record.module === "finance") return true;
  if (role === "alliance_catalyst" && record.module === "partnerships") return true;
  if ((role === "product_architect" || role === "movement_curator") && record.module === "products") return true;
  return [record.owner_user_id,record.backup_user_id,record.created_by].includes(userId);
}
function isReference(record: HqRecord) { return !!record.workflow_kind && record.workflow_kind !== "execution"; }
function canPublishVisibleReference(record: HqRecord, role: string) {
  return isReference(record) && (role === "vision_custodian" || (record.workflow_kind === "process" &&
    ((["people","work"].includes(record.module) && role === "system_steward") ||
    (record.module === "partnerships" && role === "alliance_catalyst") ||
    (record.module === "products" && role === "product_architect") ||
    (record.module === "finance" && role === "finance_steward"))));
}
function canReviewVisibleReference(record: HqRecord, role: string, userId: string) {
  return isReference(record) && record.status === "in_review" && record.created_by !== userId && record.owner_user_id !== userId &&
    (canPublishVisibleReference(record,role) || (record.module !== "finance" && role === "system_steward") ||
      (record.module === "finance" && role === "finance_steward"));
}
function canReviewVisibleRecord(record: HqRecord, role: string, userId: string) {
  return !isReference(record) && record.status === "in_review" && record.created_by !== userId && record.owner_user_id !== userId &&
    (role === "vision_custodian" || (role === "system_steward" && record.module !== "finance") ||
      (role === "finance_steward" && record.module === "finance") ||
      (["low","normal"].includes(record.priority) && (
        (role === "alliance_catalyst" && record.module === "partnerships" && ["prospect","onboarding","supervision"].includes(record.record_type)) ||
        (role === "product_architect" && record.module === "products" && ["roadmap","project","milestone"].includes(record.record_type)))));
}
function canCompleteRoutine(record: HqRecord, userId: string) {
  return !isReference(record) && record.module === "work" && ["task", "meeting_action", "recurring_obligation"].includes(record.record_type)
    && ["low","normal"].includes(record.priority) && record.owner_user_id === userId;
}
type ReferenceMode = "request_review" | "practical_review" | "publish" | "revise";
type ActionMode = "submit" | "complete" | "approve" | "return" | ReferenceMode;
const referenceModes: ReferenceMode[] = ["request_review","practical_review","publish","revise"];
const referenceLabels: Record<ReferenceMode,string> = {request_review:"Request practical review",practical_review:"Record practical review",publish:"Approve & publish guidance",revise:"Return to draft for revision"};
function RoleStatus({ status, reference = false }: { status: HqRecord["status"]; reference?: boolean }) {
  const colors: Record<HqRecord["status"], string> = {
    draft: "bg-slate-100 text-slate-700", active: "bg-blue-50 text-blue-800",
    in_review: "bg-amber-50 text-amber-900", completed: "bg-emerald-50 text-emerald-800",
    cancelled: "bg-slate-100 text-slate-500",
  };
  return <span className={"rounded-full px-2.5 py-1 text-[11px] font-bold " + colors[status]}>{reference ? ({draft:"Draft",active:"Published guidance",in_review:"Awaiting publication",completed:"Legacy completed",cancelled:"Retired"}[status]) : pretty(status)}</span>;
}

export function KaecHqWorkspace() {
  const client = useMemo(() => createBrowserSupabaseClient(), []);
  const [snapshot, setSnapshot] = useState<HqSnapshot | null>(null);
  const [schoolDesk, setSchoolDesk] = useState<SchoolDeskSnapshot | null>(null);
  const [schoolNotice, setSchoolNotice] = useState("");
  const [reportDesk, setReportDesk] = useState<HqReportingDesk | null>(null);
  const [reportNotice, setReportNotice] = useState("");
  const [access, setAccess] = useState<"loading" | "signed_out" | "denied" | "ready">("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<HqModule>("command");
  const hqAreaRef = useActiveNavScroll<HTMLElement>(tab, '[aria-pressed="true"]');
  const [search, setSearch] = useState("");
  const [registerView,setRegisterView] = useState<"execution"|"reference">("execution");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<FormFields | null>(null);
  const [editing, setEditing] = useState<HqRecord | null>(null);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberName, setMemberName] = useState("");
  const [editingMemberEmail, setEditingMemberEmail] = useState("");
  const [additionalRoles, setAdditionalRoles] = useState<string[]>([]);
  const [memberRole, setMemberRole] = useState("team_member");
  const [memberAction, setMemberAction] = useState("grant");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaFactor, setMfaFactor] = useState("");
  const [mfaQr, setMfaQr] = useState("");
  const [mfaHint, setMfaHint] = useState("");
  const [mfaCanRestart, setMfaCanRestart] = useState(false);
  const [actionRecord, setActionRecord] = useState<HqRecord | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>("submit");
  const [actionNote, setActionNote] = useState("");

  const load = useCallback(async () => {
    if (!client) { setError("KAEC sign-in is unavailable."); setAccess("denied"); return; }
    try {
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setAccess("signed_out"); return; }
      const response = await fetch("/api/khpos/hq", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      const json = await response.json() as { ok?: boolean; snapshot?: HqSnapshot; error?: string };
      if (!response.ok || !json.ok || !json.snapshot) {
        setAccess(response.status === 401 ? "signed_out" : "denied");
        setError(json.error ?? "Corporate workspace could not be loaded.");
        return;
      }
      setSnapshot(json.snapshot);
      setAccess("ready");
      setError("");
      await Promise.all([
      (async () => {
      try {
        const reportResponse = await fetch("/api/khpos/hq/reports", {
          headers: { Authorization: "Bearer " + token }, cache: "no-store",
        });
        const reportJson = await reportResponse.json() as {ok?:boolean;desk?:HqReportingDesk};
        if (reportResponse.ok && reportJson.ok && reportJson.desk) {
          setReportDesk(reportJson.desk);setReportNotice("");
        } else {setReportDesk(null);setReportNotice("Reporting Centre data is currently unavailable.");}
      } catch {setReportDesk(null);setReportNotice("Reporting schedules could not refresh. Open the Reporting Centre to retry.");}
      })(),
      (async () => {
        try {
          const schoolResponse = await fetch("/api/khpos/hq/schools", {
            headers: { Authorization: "Bearer " + token }, cache: "no-store",
          });
          const schoolJson = await schoolResponse.json() as {ok?:boolean;desk?:SchoolDeskSnapshot};
          if (schoolResponse.ok && schoolJson.ok && schoolJson.desk) {
            setSchoolDesk(schoolJson.desk);setSchoolNotice("");
          } else {setSchoolDesk(null);setSchoolNotice("School supervision data is not currently available.");}
        } catch {setSchoolDesk(null);setSchoolNotice("School supervision could not refresh. Open the School Pathfinders desk to retry.");}
      })(),
      ]);
    } catch {
      setAccess("denied");
      setError("The service could not be reached. Check your connection and try again.");
    }
  }, [client]);
  useEffect(() => {
    const id = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function act(action: string, values: Record<string, unknown> = {}) {
    if (!client) return false;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setAccess("signed_out"); return false; }
      const res = await fetch("/api/khpos/hq", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ ...values, action }),
      });
      const result = await res.json() as { ok?: boolean; snapshot?: HqSnapshot; error?: string };
      if (!res.ok || !result.ok || !result.snapshot) {
        setError(result.error ?? "The operation was not saved.");
        return false;
      }
      setSnapshot(result.snapshot);
      setAccess("ready");
      setNotice("Corporate action recorded.");
      return true;
    } catch {
      setError("The request failed. Please check your connection.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function setUpMfa(restart = false) {
    if (!client || busy || mfaQr) return;
    setBusy(true); setError(""); setMfaHint(""); setMfaCanRestart(false);
    try {
      const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      const { verified, unfinished, setupName } = getHqAuthenticator(factors.all);
      if (verified) {
        setMfaFactor(verified.id);
        setMfaHint(`An authenticator is already set up${verified.friendly_name ? ` (${verified.friendly_name})` : ""}. Enter its current code below. If you no longer have it, ask your KAEC administrator about account recovery.`);
        return;
      }
      if (unfinished && !restart) {
        setMfaFactor(unfinished.id);
        setMfaCanRestart(true);
        setMfaHint("There’s an unfinished setup. Enter its current code if you added it to your authenticator app. If you didn’t, start a fresh setup below.");
        return;
      }
      const { data, error: authError } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: setupName });
      if (authError) {
        if (authError.code === "mfa_factor_name_conflict") setError("An authenticator was just added. Tap Set up authenticator again to check its status.");
        else if (authError.code === "too_many_enrolled_mfa_factors") setError("This account has reached its authenticator limit. Ask your KAEC administrator about account recovery.");
        else setError("Could not start authenticator setup. Check your connection and try again.");
        return;
      }
      setMfaFactor(data.id); setMfaQr(data.totp.qr_code);
      if (restart) setMfaCode("");
    } catch {
      setError("Could not check your authenticators. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  async function verifyMfa() {
    if (!client || busy || !/^\d{6}$/.test(mfaCode.trim())) return;
    setBusy(true); setError("");
    try {
      let factorId = mfaFactor;
      if (!factorId) {
        const { data, error: factorsError } = await client.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const { verified, unfinished } = getHqAuthenticator(data.all);
        factorId = verified?.id ?? unfinished?.id ?? "";
        if (unfinished && !verified) setMfaCanRestart(true);
      }
      if (!factorId) { setError("Set up an authenticator first."); return; }
      const { error: authError } = await client.auth.mfa.challengeAndVerify({ factorId, code: mfaCode.trim() });
      if (authError) { setError("That code could not be verified. Check that you’re using the current code from the correct authenticator entry."); return; }
      await client.auth.refreshSession();
      setMfaQr(""); setMfaFactor(""); setMfaCode(""); setMfaHint(""); setMfaCanRestart(false);
      await load();
    } catch {
      setError("The authenticator could not be reached. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  async function signOut() {
    if (!client || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/kshc/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Session could not be cleared.");
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
      window.location.replace("/khpos");
    } catch {
      setError("Could not finish signing out. Check your connection and try again.");
      setBusy(false);
    }
  }
  function startAction(record: HqRecord, mode: ActionMode) {
    setActionRecord(record); setActionMode(mode);
    setActionNote(mode === "submit" || mode === "complete" ? record.evidence_note ?? "" : "");
    setForm(null); setEditing(null); setError("");
  }
  async function confirmAction() {
    if (!actionRecord) return;
    if (referenceModes.includes(actionMode as ReferenceMode)) {
      const success = await act("reference",{id:actionRecord.id,referenceAction:actionMode,note:actionNote,expectedUpdatedAt:actionRecord.updated_at});
      if (success) { setActionRecord(null); setActionNote(""); }
      return;
    }
    const reviewMode = actionMode === "approve" || actionMode === "return";
    const success = await act(reviewMode ? "review" : actionMode, {
      id: actionRecord.id,
      ...(reviewMode ? { decision: actionMode === "approve" ? "approve" : "return", note: actionNote } : { evidence_note: actionNote }),
    });
    if (success) { setActionRecord(null); setActionNote(""); }
  }
  async function submitRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || !isDataModule(tab)) return;
    const asReference=editing ? isReference(editing) : isHqReferenceRecord(form.record_type);
    const success = await act(editing ? "update" : "create", {
      record: { ...form, module: tab, id: editing?.id,
        owner_user_id: form.owner_user_id || null, backup_user_id: form.backup_user_id || null,
        due_on: form.due_on || null, amount: asReference ? null : form.amount || null, cadence: asReference ? "once" : form.cadence, status: asReference ? "draft" : form.status },
    });
    if (success) { setForm(null); setEditing(null); setRegisterView(asReference ? "reference" : "execution"); setSearch(""); }
  }
  const memberLabel = useCallback((id: string | null) => {
    if (!id) return "Not assigned";
    return snapshot?.members.find((m) => m.user_id === id)?.display_name ?? "Former team member";
  }, [snapshot]);
  const area = areas.find((item) => item.id === tab) ?? areas[0];
  const matching = (snapshot?.records ?? []).filter((record) => {
    const inArea = tab === "command" || record.module === tab;
    const text = (record.title + " " + record.description + " " + record.record_type).toLowerCase();
    return inArea && text.includes(search.trim().toLowerCase());
  });
  const visible = matching.filter(record => isReference(record) === (registerView === "reference"));
  const referenceActionable = (snapshot?.records ?? []).filter(record => isReference(record) && record.status === "in_review" && snapshot &&
    (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role => canPublishVisibleReference(record,role) || canReviewVisibleReference(record,role,snapshot.viewer.userId)));
  const active = (snapshot?.records ?? []).filter((record) => !isReference(record) && (record.status === "active" || record.status === "in_review"));
  const overdue = active.filter((record) => record.due_on && record.due_on < new Date().toISOString().slice(0, 10));
  const waitingReview = active.filter((record) => record.status === "in_review");
  const critical = active.filter((record) => record.priority === "critical");
  const mine = active.filter((record) => record.owner_user_id === snapshot?.viewer.userId || record.backup_user_id === snapshot?.viewer.userId);
  const compareDate = snapshot?.generatedAt?.slice(0, 10) ?? "";
  const soonDate = new Date(compareDate + "T00:00:00Z");
  if (compareDate) soonDate.setUTCDate(soonDate.getUTCDate() + 7);
  const nextWeek = compareDate ? soonDate.toISOString().slice(0, 10) : "";
  const dueSoon = active.filter((record) => !!record.due_on && !!compareDate
    && record.due_on >= compareDate && record.due_on <= nextWeek);
  const reviewable = waitingReview.filter((record) => snapshot && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role => canReviewVisibleRecord(record, role, snapshot.viewer.userId)));
  const reviewersFor = (record: HqRecord) => (snapshot?.members ?? []).filter(person => person.status === "active" &&
    [person.role,...(person.additional_roles ?? [])].some(role => canReviewVisibleRecord(record,role,person.user_id)));
  const publishersFor = (record: HqRecord) => (snapshot?.members ?? []).filter(person => person.status === "active" &&
    [person.role,...(person.additional_roles ?? [])].some(role => canPublishVisibleReference(record,role)));


  if (access === "loading") return <LoadingScreen />;
  if (access === "signed_out") return <KaecHqEntrance />;
  if (access === "denied" || !snapshot) return <main className="grid min-h-screen place-items-center bg-slate-950 px-5 text-white">
    <section className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8">
      <ShieldCheck className="size-10 text-emerald-300"/><h1 className="mt-4 text-3xl font-black">Restricted corporate workspace</h1>
      <p className="mt-3 text-sm leading-7 text-slate-300">{error}</p>
      <p className="mt-3 text-sm leading-7 text-slate-300">The Vision Custodian must be explicitly appointed before KAEC HQ opens. Initial activation requires the designated verified corporate account and MFA. KAEC HQ permissions are separate from platform administration.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button disabled={busy} onClick={() => void act("bootstrap")} className="rounded-xl bg-emerald-300 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-40">Activate if designated</button>
        <button onClick={() => void load()} className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-bold">Retry access</button>
        <Link href="/account" className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-bold">Account</Link>
      </div>
      <p className="mt-5 text-xs text-slate-400">If you have not completed MFA, verify it through your account's authenticator.</p>
      <Link href="/account" className="mt-2 inline-block text-sm font-bold text-emerald-300 underline">Account security</Link>
    </section>
  </main>;

  const privileged = snapshot.viewer.role === "vision_custodian";
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      <header className="khpos-nav-panel border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-300 text-slate-950"><Image src="/khpos-icon-192.png" width={44} height={44} alt="" className="size-11 rounded-xl" /></span>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><KaecHqMark className="size-7 shrink-0" /><p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">KAEC-NG · Private corporate workspace</p></div>
                <h1 className="text-xl font-black tracking-tight sm:text-2xl">KAEC HQ</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-xl border border-white/15 bg-white/5 px-3 py-2">{(snapshot.viewer.roles ?? [snapshot.viewer.role]).map(role => roleNames[role]).join(" · ")}</span>
              <span className={snapshot.viewer.aal === "aal2"
                ? "rounded-xl border border-emerald-300/40 bg-emerald-900/40 px-3 py-2 text-emerald-200"
                : "rounded-xl border border-amber-300/40 bg-amber-900/30 px-3 py-2 text-amber-100"}>
                MFA: {snapshot.viewer.aal === "aal2" ? "Verified" : "Not verified"}
              </span>
              <button disabled={busy} onClick={() => void load()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 px-3 hover:bg-white/10 disabled:opacity-40"><RefreshCw className="size-4" aria-hidden="true"/> Refresh</button>
              <WorkspaceSwitchLink />
              <Link href="/account" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 px-3 hover:bg-white/10"><ArrowLeft className="size-4" aria-hidden="true"/> Account</Link>
              <button disabled={busy} onClick={() => void signOut()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 px-3 hover:bg-white/10 disabled:opacity-40"><LogOut className="size-4" aria-hidden="true"/> Sign out</button>
            </div>
          </div>
          <nav aria-label="KAEC HQ tools" className="mt-4 flex gap-2 overflow-x-auto border-t border-white/10 pt-3 pb-1">
            <Link href="/khpos/hq/networks" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-emerald-300/40 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-900/50">Network Governance</Link>
            <Link href="/khpos/hq/playbooks" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-emerald-300/40 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-900/50">Leadership playbooks</Link>
            <Link href="/khpos/hq/schools" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-emerald-300/40 bg-emerald-900/30 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-900/50">School Pathfinders</Link>
            <Link href="/khpos/hq/reports" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-white/15 px-3 text-xs font-bold text-slate-200 hover:bg-white/10">Reporting Centre</Link>
            <Link href="/khpos/hq/meetings" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-white/15 px-3 text-xs font-bold text-slate-200 hover:bg-white/10">Meetings</Link>
            <Link href="/khpos/hq/ask" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border border-emerald-300/40 px-3 text-xs font-bold text-emerald-100 hover:bg-white/10">Ask KHP-OS · Training Academy</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[242px_minmax(0,1fr)] lg:gap-7">
        <nav ref={hqAreaRef} aria-label="KAEC HQ areas" className="flex min-w-0 gap-2 overflow-x-auto pb-2 lg:sticky lg:top-6 lg:flex-col lg:overflow-visible lg:self-start">
          {areas.filter((item) => snapshot.allowedModules.includes(item.id)).map((item) => {
            const Icon = item.icon;
            return <button key={item.id} onClick={() => { setTab(item.id); setRegisterView(item.id === "governance" ? "reference" : "execution"); setForm(null); setEditing(null); setActionRecord(null); setSearch(""); focusActionDestination(document.getElementById("hq-module-content")); }}
              aria-pressed={tab === item.id}
              className={"flex min-w-[10rem] shrink-0 items-start gap-2.5 rounded-2xl border p-3.5 text-left text-xs font-bold transition lg:min-w-0 " +
                (tab === item.id ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white hover:bg-slate-50")}>
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true"/><span className="min-w-0"><span className="block">{item.label}</span><span className="mt-1 hidden text-[11px] font-medium leading-4 opacity-75 lg:block">{item.subtitle}</span></span>
            </button>;
          })}
          <Link href="/khpos/hq/schools" className="min-w-[12rem] shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-left text-xs font-bold text-emerald-900 lg:min-w-0">
            <span className="block">School Pathfinders →</span>
            <span className="mt-1 block font-normal text-emerald-800">Live school commitments, follow-ups, visits and evidence</span>
          </Link>
        </nav>
        <main id="hq-module-content" tabIndex={-1} className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">Corporate operating system</p>
              <h2 className="mt-1 text-3xl font-black tracking-tight">{area.label}</h2>
              <p className="mt-1 text-sm text-slate-600">{area.subtitle}</p></div>
            {isDataModule(tab) && <button disabled={busy} onClick={() => { setForm({...newForm(tab,snapshot.viewer.userId),record_type:registerView === "reference" ? "policy" : (types[tab].find(t=>!isHqReferenceRecord(t)) ?? types[tab][0])}); setEditing(null); }}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"><Plus className="size-4"/> New record</button>}
          </div>
          {snapshot.hasMore && <p className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">The latest 300 accessible records are shown. Older records require additional filtering and pagination.</p>}

          {snapshot.viewer.aal !== "aal2" && <section className="rounded-2xl border border-amber-200 bg-white p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold"><LockKeyhole className="size-4"/> Strengthen your account security</h3>
            <p className="mt-1 text-xs leading-6 text-slate-600">MFA is required for financial changes, corporate appointments, publication and high-risk reviews. You can still read your authorised work.</p>
            {mfaHint && <p role="status" className="mt-2 text-sm text-slate-700">{mfaHint}</p>}
            {mfaQr && <div className="mt-3 flex flex-wrap items-center gap-3"><img src={mfaQr} width={150} height={150} alt="Authenticator setup QR code"/><p className="max-w-xs text-xs text-slate-600">Scan with your authenticator app, then enter its current six-digit code.</p></div>}
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <button onClick={() => void setUpMfa()} disabled={busy || !!mfaQr} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-40">Set up authenticator</button>
              {mfaCanRestart && <button type="button" disabled={busy} onClick={() => void setUpMfa(true)} className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold">Start a fresh setup</button>}
              <label className="text-xs font-semibold">Authentication code<input className={clsInput + " mt-1 w-40"} inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} maxLength={6}/></label>
              <button onClick={() => void verifyMfa()} disabled={busy || !/^\d{6}$/.test(mfaCode.trim())} className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Verify MFA</button>
            </div>
          </section>}

          {tab === "command" && <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[["My live responsibilities", mine.length, ClipboardCheck], ["Overdue work", overdue.length, CalendarClock],
                ["Reviews I can decide", reviewable.length, CheckCircle2], ["Critical open issues", critical.length, CircleAlert]].map(([label, value, Icon]) => {
                  const Component = Icon as LucideIcon;
                  return <div key={label as string} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <Component className="size-5 text-emerald-700"/><p className="mt-3 text-3xl font-black">{value as number}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-600">{label as string}</p>
                  </div>;
                })}
            </div>
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-black">Leadership attention</h3>
              <Link href="/khpos/hq/schools" className="mt-3 inline-block rounded-lg bg-emerald-800 px-4 py-2 text-xs font-bold text-white">Open live School Pathfinder desk →</Link>
              <p className="mt-1 text-xs text-slate-600">Based on accessible HQ records only; no simulated figures or school-level private data. The current view is capped at the latest 300 records.</p>
              <p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-900">Due in the next 7 days: <strong>{dueSoon.length}</strong> · Awaiting independent review: <strong>{waitingReview.length}</strong>. Review ownership before assuming another person will act.</p>
              {Array.from(new Map([...overdue, ...reviewable, ...critical, ...dueSoon].map((r) => [r.id, r])).values()).slice(0, 12).map((r) =>
                <button key={r.id} className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left text-sm hover:bg-slate-50"
                  onClick={() => {setTab(r.module);setRegisterView("execution");setSearch(r.title);focusActionDestination(document.getElementById("hq-module-content"));}}>
                  <span><strong className="block">{r.title}</strong><span className="text-xs text-slate-600">{pretty(r.module)} · {memberLabel(r.owner_user_id)}</span></span>
                  <RoleStatus status={r.status}/>
                </button>)}
              {!overdue.length && !waitingReview.length && !critical.length && !dueSoon.length && <p className="mt-4 text-sm text-slate-500">No current exceptions recorded in the visible set. This does not guarantee all work is on track.</p>}
            </section>
          </>}

          {tab === "command" && referenceActionable.length > 0 && <HqReferenceCard collapsed heading={<h3 className="text-lg font-black">Documents awaiting publication ({referenceActionable.length})</h3>} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-600">Internal guidance only. These are not overdue work or independent completion approvals.</p>
            {referenceActionable.map(r => <button key={r.id} className="mt-2 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-left text-sm hover:bg-slate-50" onClick={()=>{setTab(r.module);setRegisterView("reference");setSearch(r.title);focusActionDestination(document.getElementById("hq-module-content"));}}>
              <strong className="min-w-0 break-words">{r.title}</strong><RoleStatus status={r.status} reference/>
            </button>)}
          </HqReferenceCard>}
          {tab === "command" && reportDesk && <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-black">Corporate Reporting Lines</h3>
                <p className="mt-1 text-xs text-slate-600">Your assigned daily, weekly, monthly, quarterly and yearly reporting obligations and review queue.</p></div>
              <Link href="/khpos/hq/meetings" className="rounded-full border border-white/30 px-3 py-2">Meetings</Link>
            <Link href="/khpos/hq/reports" className="rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white">Open Reporting Centre →</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                ["Active reporting lines",reportDesk.lines.filter(l=>l.status==="active").length],
                ["Reports overdue",reportDesk.lines.filter(l=>l.status==="active" && l.next_due_on<reportDesk.generated_at.slice(0,10)).length],
                ["Awaiting review",reportDesk.submissions.filter(s=>s.status==="submitted").length],
                ["Returned for correction",reportDesk.submissions.filter(s=>s.status==="returned").length],
              ] as [string,number][]).map(([caption,value])=>
                <div key={caption} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-2xl font-black">{value}</p><p className="mt-1 text-xs text-slate-600">{caption}</p>
                </div>)}
            </div>
            {!reportDesk.lines.length && <p className="mt-3 text-sm text-slate-600">No reporting chains have been assigned. Appoint corporate leaders, create a reporting line, and set the first due date.</p>}
            {reportDesk.capped && <p className="mt-3 text-xs text-amber-900">Numbers reflect only the visible reporting records, not lifetime totals.</p>}
          </section>}
          {tab === "command" && reportNotice && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{reportNotice}</p>}

          {tab === "command" && schoolDesk && <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-lg font-black">School supervision — live commitments</h3>
                <p className="mt-1 text-xs text-slate-600">From actual licensed-school supervision records only; unverified agreement setups are not counted as supervised.</p></div>
              <Link href="/khpos/hq/schools" className="rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white">Open School Pathfinders →</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                ["Active schools", schoolDesk.engagements.filter(e => e.engagement_status === "active").length],
                ["Open commitments", schoolDesk.commitments.filter(c => !["verified","cancelled"].includes(c.status)).length],
                ["Blocked", schoolDesk.commitments.filter(c => c.status === "blocked").length],
                ["Awaiting evidence review", schoolDesk.commitments.filter(c => c.status === "evidence_submitted").length],
              ] as [string,number][]).map(([caption,value]) =>
                <div key={caption} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-2xl font-black">{value}</p><p className="mt-1 text-xs text-slate-600">{caption}</p>
                </div>)}
            </div>
            {schoolDesk.engagements.slice(0,6).map(e => {
              const tasks = schoolDesk.commitments.filter(c => c.engagement_id === e.id);
              const late = tasks.filter(c => c.due_on && c.due_on < schoolDesk.generated_at.slice(0,10) && !["verified","cancelled"].includes(c.status));
              const name = schoolDesk.organisations.find(o => o.id === e.organisation_id)?.name ?? "Registered partner school";
              const rep = schoolDesk.members.find(m => m.user_id === e.representative_user_id)?.display_name ?? "Unassigned";
              return <div key={e.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div><p className="text-sm font-bold">{name}</p>
                  <p className="mt-1 text-xs text-slate-600">Pathfinder: {rep} · {pretty(e.engagement_status)} · {tasks.length} commitments</p></div>
                <span className={"text-xs font-bold " + (late.length ? "text-red-700" : "text-slate-500")}>{late.length} overdue</span>
              </div>;
            })}
            {!schoolDesk.engagements.length && <p className="mt-4 text-sm text-slate-600">No partner agreements have been linked for supervision yet. Start by selecting existing registered schools, confirming their signed terms and assigning a Pathfinder.</p>}
            {schoolDesk.capped && <p className="mt-3 text-xs text-amber-900">Figures reflect only the capped visible record set, not complete historical totals.</p>}
          </section>}
          {tab === "command" && schoolNotice && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{schoolNotice}</p>}

          {tab === "people" && <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-lg font-black">Corporate appointments</h3>
            <p className="mt-1 text-xs text-slate-600">A school position does not create a KAEC-NG corporate appointment.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {<RecordPagination items={snapshot.members} label="HQ members" renderItem={(member) => <div key={member.user_id} className="rounded-xl bg-slate-50 p-3">
                <p className="text-sm font-bold">{member.display_name}</p><p className="text-xs text-slate-600">{[member.role, ...(member.additional_roles ?? [])].map(role => roleNames[role]).join(" · ")} · {pretty(member.status)}</p>
                {privileged && <p className="mt-1 break-all text-xs text-slate-500">{member.email}</p>}
                {privileged && member.role !== "vision_custodian" && <button type="button" className="mr-3 mt-2 text-xs font-bold text-emerald-800 underline"
                  onClick={() => {
                    setMemberAction("grant"); setEditingMemberEmail(member.email); setMemberEmail(member.email); setMemberName(member.display_name);
                    setMemberRole(member.role); setAdditionalRoles(member.additional_roles ?? []);
                  }}>Edit roles</button>}
                {privileged && member.role !== "vision_custodian" && <button disabled={busy || snapshot.viewer.aal !== "aal2"} className="mt-2 text-xs font-bold text-emerald-800 underline disabled:opacity-40"
                  onClick={() => void act("member",{ memberAction: member.status === "active" ? "suspend" : "reactivate", email: member.email, display_name: member.display_name, role: member.role })}>
                  {member.status === "active" ? "Suspend corporate access" : "Reactivate corporate access"}
                </button>}
              </div>} />}
            </div>
            {privileged && <form className="mt-5 grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2" onSubmit={(event) => {
              event.preventDefault();
              void act("member", { memberAction, email: memberEmail, display_name: memberName, role: memberRole, additional_roles: editingMemberEmail === memberEmail || additionalRoles.length ? additionalRoles : undefined }).then((done) => { if (done) {setMemberEmail("");setMemberName("");setAdditionalRoles([]);setEditingMemberEmail("");} });
            }}>
              <h4 className="sm:col-span-2 text-sm font-black">Manage a verified KAEC account</h4>
              <label className={clsLabel}>Appointment action<select className={clsInput} value={memberAction} onChange={(e) => setMemberAction(e.target.value)}>
                <option value="grant">Grant or change role</option><option value="suspend">Suspend access</option><option value="reactivate">Reactivate access</option>
              </select></label>
              <label className={clsLabel}>Email<input required type="email" value={memberEmail} onChange={(e) => { setMemberEmail(e.target.value); setEditingMemberEmail(""); setAdditionalRoles([]); }} className={clsInput}/></label>
              <label className={clsLabel}>Name<input required minLength={2} value={memberName} onChange={(e) => setMemberName(e.target.value)} className={clsInput}/></label>
              <label className={clsLabel}>Primary company role<select className={clsInput} value={memberRole} onChange={(e) => setMemberRole(e.target.value)}>
                {Object.entries(roleNames).filter(([key]) => key !== "vision_custodian").map(([key,value]) => <option key={key} value={key}>{value}</option>)}
              </select></label>
              {memberAction === "grant" && <fieldset className="grid gap-2 rounded-xl border p-3 sm:col-span-2 sm:grid-cols-2">
                <legend className="px-1 text-sm font-bold">Additional company roles</legend>
                {Object.entries(roleNames).filter(([role]) => !["vision_custodian", "school_pathfinder", memberRole].includes(role)).map(([role, label]) => (
                  <label key={role} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={additionalRoles.includes(role)} onChange={event => {
                      setAdditionalRoles(current => event.target.checked ? [...current, role] : current.filter(value => value !== role));
                    }} />{label}
                  </label>
                ))}
                <p className="text-xs text-slate-600 sm:col-span-2">Any active HQ member can be assigned Pathfinder work.</p>
              </fieldset>}
              <button disabled={busy || snapshot.viewer.aal !== "aal2"} className="self-end rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Approve appointment</button>
              <p className="sm:col-span-2 text-xs text-slate-500">Requires Vision Custodian permission and verified MFA. Suspensions and succession approvals must remain approved actions.</p>
            </form>}
          </section>}

          {isDataModule(tab) && <>
            {tab === "partnerships" && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              Use <Link className="font-bold underline" href="/khpos/hq/schools">School Pathfinders</Link> to assign KAEC representatives, map signed supervision commitments, record virtual-first follow-ups and track visits. School access approvals stay in the separate <Link className="font-bold underline" href="/khpos/admin/partnerships">KHP-OS Partnership Registry</Link> with its own permissions.
            </div>}
            {tab === "finance" && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Budgets and obligations remain separate from independently reviewed cash snapshots. This workspace does not process payments or replace accounting reconciliation.
            </div>}
            {tab === "finance" && snapshot.allowedModules.includes("finance") && <><HqCashReview key={snapshot.viewer.userId} userId={snapshot.viewer.userId} aal={snapshot.viewer.aal}/><HqCampusFinanceSummary key={"campus-"+snapshot.viewer.userId}/><HqCapitalDesk key={"capital-"+snapshot.viewer.userId} userId={snapshot.viewer.userId} aal={snapshot.viewer.aal} members={snapshot.members}/><HqCompoundingDesk key={"finance-compounding-"+snapshot.viewer.userId} scope="finance" userId={snapshot.viewer.userId} aal={snapshot.viewer.aal} members={snapshot.members}/></>}
            {tab === "governance" && snapshot.allowedModules.includes("governance") && <HqCompoundingDesk key={"expansion-compounding-"+snapshot.viewer.userId} scope="expansion" userId={snapshot.viewer.userId} aal={snapshot.viewer.aal} members={snapshot.members}/>}
            {tab === "work" && <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
              For daily, weekly, monthly, quarterly and yearly work, completing one evidenced cycle creates the next occurrence automatically. Termly work remains a manual scheduling decision. This does not send push alerts or emails.
            </div>}
            {form && <form key={editing?.id ?? "new"} {...actionDestination} onSubmit={(event) => void submitRecord(event)} className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between"><h3 className="text-lg font-black">{editing ? "Edit corporate record" : "New " + pretty(tab) + " record"}</h3>
                <button type="button" onClick={() => {setForm(null);setEditing(null);}} className="text-xs font-bold text-slate-500 underline">Close</button></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className={clsLabel}>Title<input required minLength={4} maxLength={180} className={clsInput} value={form.title} onChange={(e) => setForm({...form,title:e.target.value})}/></label>
                <label className={clsLabel}>Record type<select disabled={!!editing} className={clsInput} value={form.record_type} onChange={(e) => setForm({...form,record_type:e.target.value,status:"draft",cadence:"once",amount:""})}>{types[tab].map((t) => <option value={t} key={t}>{pretty(t)}</option>)}</select></label>
                <label className={clsLabel}>Status<select disabled={editing ? isReference(editing) : isHqReferenceRecord(form.record_type)} className={clsInput} value={form.status} onChange={(e) => setForm({...form,status:e.target.value})}>
                  {["draft","active","cancelled"].map((s) => <option value={s} key={s}>{pretty(s)}</option>)}</select></label>
                <label className={clsLabel}>Priority<select className={clsInput} value={form.priority} onChange={(e) => setForm({...form,priority:e.target.value})}>
                  {["low","normal","high","critical"].map((s) => <option value={s} key={s}>{pretty(s)}</option>)}</select></label>
                <label className={clsLabel}>Accountable owner<select className={clsInput} value={form.owner_user_id} onChange={(e) => setForm({...form,owner_user_id:e.target.value})}><option value="">Not assigned</option>
                  {snapshot.members.filter((m) => m.status === "active").map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name} — {roleNames[m.role]}</option>)}</select></label>
                <label className={clsLabel}>Backup person<select className={clsInput} value={form.backup_user_id} onChange={(e) => setForm({...form,backup_user_id:e.target.value})}><option value="">Not assigned</option>
                  {snapshot.members.filter((m) => m.status === "active" && m.user_id !== form.owner_user_id).map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
                <label className={clsLabel}>{(editing ? isReference(editing) : isHqReferenceRecord(form.record_type)) ? "Review date (optional)" : "Due date"}<input type="date" className={clsInput} value={form.due_on} onChange={(e) => setForm({...form,due_on:e.target.value})}/></label>
                {tab === "work" && !(editing ? isReference(editing) : isHqReferenceRecord(form.record_type)) && <label className={clsLabel}>How often the work repeats<select className={clsInput} value={form.cadence} onChange={(e) => setForm({...form,cadence:e.target.value})}>{["once","daily","weekly","monthly","termly","quarterly","yearly"].map((s) => <option key={s} value={s}>{pretty(s)}</option>)}</select><span className="text-[11px] text-slate-500">Choose a due date for recurring work. Termly dates are scheduled manually.</span></label>}
                {tab === "finance" && !(editing ? isReference(editing) : isHqReferenceRecord(form.record_type)) && <>
                  <label className={clsLabel}>Amount<input className={clsInput} type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({...form,amount:e.target.value})}/></label>
                  <label className={clsLabel}>Currency<select className={clsInput} value={form.currency} onChange={(e) => setForm({...form,currency:e.target.value})}>{["NGN","USD","GBP","EUR"].map((s) => <option key={s}>{s}</option>)}</select></label>
                </>}
                <div className="sm:col-span-2 space-y-1.5">
                  <label className={clsLabel}>Description, procedure or supporting note
                    <textarea rows={4} maxLength={5000} value={form.description} onChange={(e) => setForm({...form,description:e.target.value})} className={clsInput}/>
                  </label>
                  {templates[form.record_type] && <button type="button" className="text-left text-xs font-bold text-emerald-800 underline"
                    onClick={() => setForm({...form, description: form.description ? form.description + "\n\n" + templates[form.record_type] : templates[form.record_type]})}>Insert {pretty(form.record_type)} outline</button>}
                </div>
                <label className={clsLabel + " sm:col-span-2"}>Evidence or progress note (optional until submission)
                  <textarea rows={3} maxLength={5000} value={form.evidence_note} onChange={(e) => setForm({...form,evidence_note:e.target.value})} className={clsInput} placeholder="What has actually been done, checked or observed? Do not include passwords or private student information."/>
                </label>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <button disabled={busy || (tab === "finance" && snapshot.viewer.aal !== "aal2")} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Saving…" : "Save corporate record"}</button>
                <p className="text-xs text-slate-500">Changes preserve history. Reviewed records cannot be silently overwritten.</p>
              </div>
            </form>}
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-black">Corporate register</h3>
                <label className="text-xs font-semibold text-slate-600">Search records<input aria-label="Search corporate records" placeholder="Title, type or notes" value={search} onChange={(e) => setSearch(e.target.value)} className={clsInput + " mt-1 sm:w-64"}/></label>
              </div>
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Register view">
                <button type="button" aria-pressed={registerView==="execution"} onClick={()=>{setRegisterView("execution");setActionRecord(null);}} className={"rounded-lg border px-3 py-2 text-xs font-bold "+(registerView==="execution"?"border-emerald-700 bg-emerald-50 text-emerald-900":"border-slate-300")}>Work & decisions ({matching.filter(r=>!isReference(r)).length})</button>
                <button type="button" aria-pressed={registerView==="reference"} onClick={()=>{setRegisterView("reference");setActionRecord(null);}} className={"rounded-lg border px-3 py-2 text-xs font-bold "+(registerView==="reference"?"border-emerald-700 bg-emerald-50 text-emerald-900":"border-slate-300")}>Policies & processes ({matching.filter(isReference).length})</button>
              </div>
              <div className="mt-4 space-y-3">
                {visible.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 p-7 text-sm text-slate-600">No matching corporate records yet. Start with a real responsibility, agreement, process or decision.</div>}
                {<RecordPagination preserveDrafts items={visible} label="HQ records" renderItem={(record) => <HqReferenceCard key={record.id} collapsed={isReference(record) || isHqReferenceRecord(record.record_type)} className="rounded-xl border border-slate-200 p-4" heading={
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500">{isReference(record) ? (record.workflow_kind === "governance" ? "Governance document" : "Operating process") : pretty(record.record_type)} · {pretty(record.priority)} priority</p>
                      <h4 className="mt-1 break-words text-base font-black">{record.title}</h4></div>
                    <RoleStatus status={record.status} reference={isReference(record)}/>
                  </div>
                }>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{record.description}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                    <span>Owner: <strong>{memberLabel(record.owner_user_id)}</strong></span><span>Backup: <strong>{memberLabel(record.backup_user_id)}</strong></span>
                    <span>{isReference(record) ? "Review date" : "Due"}: <strong>{dateOnly(record.due_on)}</strong></span>
                    {record.cadence !== "once" && <span>How often: <strong>{pretty(record.cadence)}</strong>{record.module === "work" && record.cadence !== "termly" ? " · Cycle " + (record.cycle_index ?? 1) : ""}</span>}
                    {record.module === "finance" && record.amount !== null && <span>Amount: <strong>{record.currency} {Number(record.amount).toLocaleString()}</strong></span>}
                    <span>Updated: {new Date(record.updated_at).toLocaleDateString()}</span>
                  </div>
                  {!isReference(record) && record.status === "in_review" && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-950">
                    <strong>Approval route:</strong> {reviewersFor(record).length
                      ? reviewersFor(record).map(p => p.display_name + " (" + roleNames[p.role] + ")").join(", ")
                      : "No eligible independent reviewer has been appointed. The author and accountable owner cannot approve their own controlled submission."}
                    <p className="mt-1">Routine work can be verified by an eligible departmental leader within scope; controlled work requires the authorised independent reviewer. Binding legal, constitutional, equity and payment decisions still require their formal external approvals.</p>
                    {record.created_by === snapshot.viewer.userId && !record.reviewed_by && <button disabled={busy}
                      className="mt-2 rounded-lg border border-amber-500 bg-white px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-40"
                      onClick={() => void act("withdraw",{id:record.id})}>Withdraw my submission for revision</button>}
                  </div>}
                  {record.evidence_note && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700"><strong>{isReference(record)?"Previous notes:":"Evidence/progress:"}</strong> <span className="whitespace-pre-wrap">{record.evidence_note}</span></div>}
                  {record.review_note && <div className="mt-2 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900"><strong>{isReference(record) ? (record.reviewed_by ? "Practical review:" : "Document workflow note:") : record.reviewed_by ? "Independent review:" : "Completion method:"}</strong> <span className="whitespace-pre-wrap">{record.review_note}</span></div>}
                  {isReference(record) ? <>
                    <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-700">
                      <strong>Publication authority:</strong> {publishersFor(record).map(p=>p.display_name).join(", ") || "No eligible publisher appointed"}.
                      <p className="mt-1">Practical review is optional. Publication adopts internal guidance only; it does not verify completed work, grant spending rights, execute agreements or appoint people.</p>
                      {record.published_at && <p className="mt-2"><strong>Published by:</strong> {memberLabel(record.published_by ?? null)} · {new Date(record.published_at).toLocaleDateString()}<br/>{record.publication_note}</p>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {record.status==="draft" && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role=>canEditVisibleRecord(record,role,snapshot.viewer.userId)) && <>
                        <button disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" onClick={()=>{setEditing(record);setForm(recordForm(record));setActionRecord(null);}}>Edit draft</button>
                        <button disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" onClick={()=>startAction(record,"request_review")}>Request practical review</button>
                      </>}
                      {record.status==="in_review" && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role=>canReviewVisibleReference(record,role,snapshot.viewer.userId)) &&
                        <button disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold" onClick={()=>startAction(record,"practical_review")}>Record practical review</button>}
                      {["draft","in_review"].includes(record.status) && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role=>canPublishVisibleReference(record,role)) &&
                        <button disabled={busy} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white" onClick={()=>startAction(record,"publish")}>Approve & publish guidance</button>}
                      {(snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role=>record.status==="active" ? canPublishVisibleReference(record,role) : record.status==="in_review" && canEditVisibleRecord(record,role,snapshot.viewer.userId)) &&
                        <button disabled={busy} className="rounded-lg border border-amber-500 px-3 py-2 text-xs font-bold text-amber-900" onClick={()=>startAction(record,"revise")}>Return to draft for revision</button>}
                    </div>
                    {actionRecord?.id===record.id && referenceModes.includes(actionMode as ReferenceMode) && <form {...actionDestination} onSubmit={event=>{event.preventDefault();void confirmAction();}} className="mt-3 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="font-bold text-sm">{referenceLabels[actionMode as ReferenceMode]}</p>
                      <p className="text-xs text-emerald-950">{actionMode==="publish"?"Confirm adoption as internal operating guidance. Verify any required external approvals separately. MFA is required.":actionMode==="revise"?"The document returns to draft; prior published content and history are retained in the audit trail.":actionMode==="practical_review"?"Record operational feedback; this does not publish the document.":"Ask for practical feedback before adoption; publication remains separate."}</p>
                      <label className={clsLabel}>Decision or review note<textarea required minLength={12} maxLength={2000} rows={3} className={clsInput} value={actionNote} onChange={event=>setActionNote(event.target.value)}/></label>
                      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white">Confirm {actionMode==="publish"?"publication":actionMode==="revise"?"revision":"review action"}</button><button type="button" onClick={()=>setActionRecord(null)} className="rounded-lg border border-emerald-400 px-4 py-2.5 text-xs font-bold">Cancel</button></div>
                    </form>}
                  </> : <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {record.status !== "completed" && record.status !== "cancelled" && record.status !== "in_review" && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role => canEditVisibleRecord(record,role,snapshot.viewer.userId)) &&
                      <button disabled={busy} onClick={() => { setTab(record.module);setEditing(record);setForm(recordForm(record)); setActionRecord(null); }}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-40">Edit record</button>}
                    {record.status === "active" && (snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role => canEditVisibleRecord(record,role,snapshot.viewer.userId)) && <>
                      <button disabled={busy} onClick={() => startAction(record,"submit")} className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Submit for verification</button>
                      {canCompleteRoutine(record,snapshot.viewer.userId) &&
                        <button disabled={busy} onClick={() => startAction(record,"complete")} className="rounded-lg border border-emerald-600 px-3 py-2 text-xs font-bold text-emerald-900 disabled:opacity-40">Log routine completion</button>}
                    </>}
                    {(snapshot.viewer.roles ?? [snapshot.viewer.role]).some(role => canReviewVisibleRecord(record,role,snapshot.viewer.userId)) &&
                      <>
                        <button disabled={busy} onClick={() => startAction(record,"approve")} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Verify completion</button>
                        <button disabled={busy} onClick={() => startAction(record,"return")} className="rounded-lg border border-amber-500 px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-40">Return to owner</button>
                      </>}
                  </div>
                  {actionRecord?.id === record.id && <form {...actionDestination} onSubmit={(event) => {event.preventDefault(); void confirmAction();}} className="mt-3 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-sm font-bold">{actionMode === "submit" ? "Submit evidence for independent review" : actionMode === "complete" ? "Attest that your routine work is complete" : actionMode === "approve" ? "Record independent approval" : "Return this work with a clear reason"}</p>
                    <p className="text-xs text-emerald-950">{actionMode === "complete" ? "Only routine, non-critical work may be owner-attested. This is not independent approval." : actionMode === "submit" ? "The author and accountable owner cannot independently verify this record." : "An auditable review note is required. Make your decision based on real evidence."}</p>
                    <label className={clsLabel}>{actionMode === "approve" || actionMode === "return" ? "Reviewer decision and reason" : "Evidence of work completed"}
                      <textarea required minLength={actionMode === "approve" || actionMode === "return" ? 12 : 15} maxLength={actionMode === "approve" || actionMode === "return" ? 2000 : 5000} rows={3} className={clsInput} value={actionNote} onChange={(event) => setActionNote(event.target.value)} />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={busy} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40">Confirm {actionMode === "return" ? "return" : actionMode === "approve" ? "approval" : actionMode === "submit" ? "submission" : "routine completion"}</button>
                      <button type="button" onClick={() => setActionRecord(null)} className="rounded-lg border border-emerald-400 px-4 py-2.5 text-xs font-bold">Cancel</button>
                    </div>
                  </form>}
                  </>}
                </HqReferenceCard>} />}
              </div>
            </section>
          </>}
          <p className="text-xs leading-6 text-slate-500">KAEC HQ is separate from school KHP-OS. Your view is permission-limited. Operational work requires people and evidence; this platform does not replace formal legal or financial approvals.</p>
        </main>
      </div>
    </div>
  );
}
