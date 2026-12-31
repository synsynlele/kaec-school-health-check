"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";

import { plainLabel } from "@/lib/khpos/plain-language";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  LibraryBig,
  Loader2,
  Search,
  ShieldCheck,
  Wrench,
  Workflow,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { PolicyGovernance, type PolicyCentreView } from "@/components/khpos/ops/PolicyGovernance";
import { PolicyArchives } from "@/components/khpos/ops/PolicyMaintenance";
import { ProcessGovernance } from "@/components/khpos/ops/ProcessGovernance";
import { ToolUsageGuide } from "@/components/khpos/ops/ToolUsageGuide";
import { ProcessDocument } from "@/components/khpos/ops/ProcessDocument";
import type {
  KhposOpsLibrary,
  KhposOpsPolicy,
} from "@/lib/khpos/ops/library";

type Tab = "policies" | "processes" | "tools";

function readable(value: string) { return plainLabel(value); }

function SectionList({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  if (!items.length) return null;
  return (
    <section>
      <h4 className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">
        {title}
      </h4>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
        {items.map((item, index) => (
          <li key={`${title}-${index}`} className="flex gap-2">
            <CheckCircle2 className="mt-1 size-3.5 shrink-0 text-mint-700" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PolicyDocument({
  organisationId,
  policy,
  busyVersionId,
  onAcknowledge,
  initiallyOpen,
}: {
  organisationId: string;
  policy: KhposOpsPolicy;
  busyVersionId: string | null;
  onAcknowledge: (policy: KhposOpsPolicy) => void;
  initiallyOpen: boolean;
}) {
  const [expanded, setExpanded] = useState(initiallyOpen);
  const version = policy.activeVersion;
  const [downloading,setDownloading]=useState(false);
  const [downloadError,setDownloadError]=useState("");
  async function downloadPolicy(){
    if(!version||downloading)return;
    setDownloading(true);setDownloadError("");
    try{
      const token=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session?.access_token;
      if(!token)throw new Error("Sign in again.");
      const response=await fetch(`/api/khpos/ops/policy-pdf/${organisationId}?policy=${encodeURIComponent(policy.id)}&version=${encodeURIComponent(version.id)}`,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      if(!response.ok)throw new Error("This approved policy could not be downloaded.");
      const url=URL.createObjectURL(await response.blob()),anchor=document.createElement("a");
      anchor.href=url;anchor.download=policy.code+"-v"+version.version+".pdf";document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setDownloadError(e instanceof Error?e.message:"Download unavailable.");}finally{setDownloading(false);}
  }

  return (
    <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)} className="group rounded-[28px] border border-slate-200 bg-white shadow-sm open:shadow-md">
      <summary className="cursor-pointer list-none p-6 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-black text-brand-800">
                {policy.code}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black uppercase text-slate-600">
                {policy.priority}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold capitalize text-slate-600">
                {readable(policy.operatingSystem)}
              </span>
              {policy.requiredForMyRole && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-black text-amber-800">
                  Required for my role
                </span>
              )}
            </div>
            <h3 className="mt-3 text-xl font-black text-slate-950">{policy.name}</h3>
            <p className="mt-2 text-sm text-slate-500">Person responsible: {policy.ownerLabel}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {version ? (
              <span className="rounded-full bg-mint-50 px-3 py-1.5 text-xs font-black text-mint-800">
                Active v{version.version}
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black text-slate-600">
                Registered · document pending
              </span>
            )}
            {policy.acknowledgedAt && (
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-black text-emerald-800">
                Acknowledged
              </span>
            )}
          </div>
        </div>
      </summary>

      <div className="border-t border-slate-100 px-6 pb-8 pt-6 sm:px-7">
        {!version ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm leading-6 text-slate-600">
            This policy is registered but has no approved active document version. There is nothing you can acknowledge yet. Your school leadership must approve and publish the policy first.
          </div>
        ) : (
          <article className="space-y-7">
            <header className="rounded-3xl bg-slate-950 p-6 text-white">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-mint-300">
                Controlled School Policy
              </p>
              <h3 className="mt-3 text-2xl font-black">{policy.name}</h3>
              <div className="mt-4 grid gap-2 text-xs text-slate-300 sm:grid-cols-2 lg:grid-cols-4">
                <p><strong className="text-white">Policy:</strong> {policy.code}</p>
                <p><strong className="text-white">Version:</strong> {version.version}</p>
                <p><strong className="text-white">Effective:</strong> {version.effectiveDate ?? "On approval"}</p>
                <p><strong className="text-white">Review:</strong> {version.reviewDate ?? "Not scheduled"}</p>
              </div>
            </header>

            <div className="grid gap-7 lg:grid-cols-2">
              <section>
                <h4 className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">Purpose</h4>
                <p className="mt-3 text-sm leading-7 text-slate-700">{version.purpose}</p>
              </section>
              <section>
                <h4 className="text-xs font-black uppercase tracking-[0.16em] text-brand-700">Where this applies</h4>
                <p className="mt-3 text-sm leading-7 text-slate-700">{version.scope}</p>
              </section>
            </div>

            <button type="button" disabled={downloading} onClick={()=>void downloadPolicy()} className="min-h-11 rounded-xl border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-bold text-brand-900 disabled:opacity-50">{downloading?"Preparing PDF…":"Download approved policy (PDF)"}</button>
            {downloadError&&<p role="alert" className="text-sm text-red-800">{downloadError}</p>}
            <SectionList title="Principles" items={version.principles} />
            <SectionList title="Policy statements" items={version.policyStatements} />
            <SectionList title="Roles & responsibilities" items={version.rolesResponsibilities} />
            <SectionList title="Rules & requirements" items={version.rules} />
            <SectionList title="Exceptions" items={version.exceptions} />
            <SectionList title="Escalation & non-compliance" items={version.escalation} />
            <SectionList title="Records & evidence" items={version.recordsEvidence} />

            {!policy.acknowledgedAt && policy.canAcknowledge === false && <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">Available for reading. Your current school role is not assigned to acknowledge this version.</p>}
            {!policy.acknowledgedAt && policy.canAcknowledge !== false && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <p className="font-black text-amber-950">{policy.acknowledgementRequired ? "Acknowledgement required" : "Policy acknowledgement available"}</p>
                <p className="mt-2 text-sm leading-6 text-amber-900">
                  After reading this approved policy, confirm that you understand it. You can acknowledge the current version even if your additional staff position is still pending. A future material revision will require a fresh acknowledgement.
                </p>
                <button
                  type="button"
                  disabled={busyVersionId === version.id}
                  onClick={() => onAcknowledge(policy)}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-black text-white disabled:opacity-60"
                >
                  {busyVersionId === version.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-4" />
                  )}
                  Acknowledge policy
                </button>
              </div>
            )}
          </article>
        )}
      </div>
    </details>
  );
}

export function InstitutionalLibrary({
  organisationId,
  initialTab = "policies",
  initialQuery = "",
  initialCriticalOnly = false,
  initialEditId = "",
  initialProcessId = "",
}: {
  organisationId: string;
  initialTab?: Tab;
  initialQuery?: string;
  initialCriticalOnly?: boolean;
  initialEditId?: string;
  initialProcessId?: string;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [library, setLibrary] = useState<KhposOpsLibrary | null>(null);
  const tab = initialTab;
  const [query, setQuery] = useState(initialQuery);
  const [focusedProcessId, setFocusedProcessId] = useState(initialProcessId);
  const [sortOrder, setSortOrder] = useState<"default" | "name_asc" | "name_desc">("default");
  const [requiredOnly, setRequiredOnly] = useState(false);
  const [policyStatus, setPolicyStatus] = useState<"all" | "published" | "unpublished" | "review_due" | "unacknowledged">("all");
  const [category, setCategory] = useState("");
  const [policyView, setPolicyView] = useState<PolicyCentreView>(initialEditId || initialQuery || initialCriticalOnly ? "school" : "templates");
  const [policyPageSize, setPolicyPageSize] = useState(20);
  const [policyPage, setPolicyPage] = useState(1);
  const [criticalOnly, setCriticalOnly] = useState(initialCriticalOnly);
  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);
  const [error, setError] = useState(
    supabase ? "" : "KHP-OS sign-in is not configured.",
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const token = data.session?.access_token;
      if (!token) {
        setError("Your session has ended. Sign in again to continue.");
        return;
      }

      const response = await fetch(`/api/khpos/ops/library/${organisationId}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = (await response.json()) as {
        ok?: boolean;
        library?: KhposOpsLibrary;
        error?: string;
      };

      if (!active) return;
      if (!response.ok || !body.ok || !body.library) {
        setError(body.error ?? "Institutional library could not be loaded.");
        return;
      }

      setLibrary(body.library);
      if (!initialEditId && !initialQuery && !initialCriticalOnly) setPolicyView(body.library.policies.some(p=>p.adopted ?? Boolean(p.activeVersion)) ? "school" : "templates");
      setError("");
    });

    return () => {
      active = false;
    };
  }, [organisationId, supabase, initialEditId, initialQuery, initialCriticalOnly]);

  useEffect(() => {
    if (!library || !focusedProcessId || tab !== "processes") return;
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(`library-process-${focusedProcessId}`);
      element?.scrollIntoView({behavior:"smooth",block:"start"});
      element?.focus({preventScroll:true});
    });
    return () => window.cancelAnimationFrame(frame);
  }, [library, focusedProcessId, tab]);

  async function acknowledge(policy: KhposOpsPolicy) {
    if (!supabase || !policy.activeVersion) return;
    setBusyVersionId(policy.activeVersion.id);
    setError("");

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setBusyVersionId(null);
      setError("Your session has ended. Sign in again to continue.");
      return;
    }

    const response = await fetch(`/api/khpos/ops/library/${organisationId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "acknowledge_policy",
        policyVersionId: policy.activeVersion.id,
      }),
    });

    const body = (await response.json()) as {
      ok?: boolean;
      library?: KhposOpsLibrary;
      error?: string;
    };

    setBusyVersionId(null);

    if (!response.ok || !body.ok || !body.library) {
      setError(body.error ?? "Policy acknowledgement could not be recorded.");
      return;
    }

    setLibrary(body.library);
  }

  if (!library && !error) {
    return <LoadingScreen />;
  }

  if (error && !library) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-white">
        <div className="max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
          <LibraryBig className="mx-auto size-9 text-amber-300" />
          <h1 className="mt-4 text-2xl font-black">School library unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{error}</p>
          <Link
            href={`/khpos/${organisationId}/work`}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-slate-950"
          >
            <ArrowLeft className="size-4" />
            Today
          </Link>
        </div>
      </main>
    );
  }

  if (!library) return null;

  const canEditDocuments = library.operatingRoleCodes.some((code) => ["SCHOOL_CUSTODIAN", "VISION_CUSTODIAN", "SCHOOL_GUARDIAN", "ACADEMIC_INSPECTOR", "SKILL_INSPECTOR", "SECTIONAL_PROMOTER"].includes(code));
  const needle = query.trim().toLowerCase();
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const reviewDue = (item: KhposOpsPolicy) => Boolean(item.activeVersion?.reviewDate && item.activeVersion.reviewDate <= today);
  const schoolPolicies = library.policies.filter(item => (item.adopted ?? Boolean(item.activeVersion || item.code.includes("-CUSTOM-"))) || ((requiredOnly || criticalOnly) && item.requiredForMyRole));
  const categoryOptions = [...new Set(schoolPolicies.map((item) => item.operatingSystem))].sort((a,b) => readable(a).localeCompare(readable(b)));
  const policies = schoolPolicies.filter(
    (item) =>
      (!requiredOnly || item.requiredForMyRole) &&
      (!category || item.operatingSystem === category) &&
      (policyStatus === "all" || (policyStatus === "published" && Boolean(item.activeVersion)) ||
        (policyStatus === "unpublished" && !item.activeVersion) || (policyStatus === "review_due" && reviewDue(item)) ||
        (policyStatus === "unacknowledged" && Boolean(item.activeVersion) && item.acknowledgementRequired && !item.acknowledgedAt)) &&
      (!criticalOnly || (item.priority === "C0" && !item.activeVersion)) &&
      (!needle ||
        `${item.code} ${item.name} ${item.operatingSystem} ${item.ownerLabel}`
          .toLowerCase()
          .includes(needle)),
  );
  const processes = library.processes.filter(
    (item) =>
      (!focusedProcessId || item.id === focusedProcessId) &&
      (!criticalOnly || (item.criticality === "P0" && !item.activeVersion)) &&
      (!needle ||
        `${item.code} ${item.title} ${item.operatingSystem} ${item.ownerLabel}`
          .toLowerCase()
          .includes(needle)),
  );
  const tools = library.tools.filter((item) =>
    !needle ||
    `${item.code} ${item.name} ${item.toolType} ${item.purpose}`
      .toLowerCase()
      .includes(needle),
  );

  if (sortOrder !== "default") {
    const direction = sortOrder === "name_asc" ? 1 : -1;
    policies.sort((a, b) => direction * a.name.localeCompare(b.name));
    processes.sort((a, b) => direction * a.title.localeCompare(b.title));
    tools.sort((a, b) => direction * a.name.localeCompare(b.name));
  }

  const policyPageCount = Math.max(1, Math.ceil(policies.length / policyPageSize));
  const visiblePage = Math.min(policyPage, policyPageCount);
  const visiblePolicies = policies.slice((visiblePage - 1) * policyPageSize, visiblePage * policyPageSize);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <ActionFeedback busy={Boolean(busyVersionId)} error={error ?? ""} notice={""} onDismiss={() => { setError(""); }} />
      <section className="khpos-hero bg-gradient-to-br from-slate-950 via-brand-950 to-brand-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
          <div className="flex items-center justify-between gap-4">
            <span className="rounded-full border border-mint-300/30 bg-mint-300/10 px-3 py-1 text-xs font-bold text-mint-200">
              School operations
            </span>
            <Link
              href={`/khpos/${organisationId}/work`}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-black text-white"
            >
              <ArrowLeft className="size-4" />
              Today
            </Link>
          </div>

          <h1 className="mt-5 max-w-4xl text-3xl font-black tracking-tight sm:text-5xl">
            School library
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-brand-100 sm:text-base">
            One controlled source for what your school requires, how work should happen and the tools people use to execute it. Your school policies are separate from available KAEC master standards.
          </p>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link href={`/khpos/${organisationId}/library?tab=policies#library-records`}
              onClick={() => { setFocusedProcessId(""); setQuery(""); setCriticalOnly(false); setRequiredOnly(false); }}
              className="rounded-2xl border border-white/10 bg-white/10 p-4 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
              <p className="text-xs font-bold text-brand-100">My school policies</p>
              <p className="mt-1 text-3xl font-black">{library.policies.filter(item=>item.adopted ?? Boolean(item.activeVersion)).length}</p>
              <p className="mt-1 text-xs text-brand-100">{library.summary.activePolicyDocuments} approved documents</p>
            </Link>
            <Link href={`/khpos/${organisationId}/library?tab=policies#library-records`}
              onClick={() => { setFocusedProcessId(""); setQuery(""); setCriticalOnly(false); setRequiredOnly(true); setPolicyView("school"); }}
              className="rounded-2xl border border-white/10 bg-white/10 p-4 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
              <p className="text-xs font-bold text-brand-100">Required for me</p>
              <p className="mt-1 text-3xl font-black">{library.summary.requiredPolicyCount}</p>
              <p className="mt-1 text-xs text-brand-100">{library.summary.unacknowledgedRequiredPolicies} acknowledgement(s) open</p>
            </Link>
            <Link href={`/khpos/${organisationId}/library?tab=processes#library-records`}
              onClick={() => { setFocusedProcessId(""); setQuery(""); setCriticalOnly(false); setRequiredOnly(false); }}
              className="rounded-2xl border border-white/10 bg-white/10 p-4 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
              <p className="text-xs font-bold text-brand-100">Process register</p>
              <p className="mt-1 text-3xl font-black">{library.summary.processCount}</p>
              <p className="mt-1 text-xs text-brand-100">{library.summary.activeProcessDocuments} fully published processes</p>
            </Link>
            <Link href={`/khpos/${organisationId}/library?tab=tools#library-records`}
              onClick={() => { setFocusedProcessId(""); setQuery(""); setCriticalOnly(false); setRequiredOnly(false); }}
              className="rounded-2xl border border-white/10 bg-white/10 p-4 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
              <p className="text-xs font-bold text-brand-100">Reusable tools</p>
              <p className="mt-1 text-3xl font-black">{library.summary.toolCount}</p>
              <p className="mt-1 text-xs text-brand-100">Shared execution instruments</p>
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <section id="library-records" className="flex scroll-mt-24 flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 sm:grid-cols-4">
            {([
              ["policies", "Policies", FileText],
              ["processes", "Processes", Workflow],
              ["tools", "Tools", Wrench],
              ["playbooks", "Playbooks", BookOpen],
            ] as const).map(([value, label, Icon]) => (
              <Link
                key={value}
                href={`/khpos/${organisationId}/library?tab=${value}`}
                aria-current={String(tab) === value ? "page" : undefined}
                onClick={() => { setFocusedProcessId(""); setQuery(""); setCriticalOnly(false); setRequiredOnly(false); }}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition ${
                  String(tab) === value ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"
                }`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            ))}
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
            {tab !== "tools" && (
              <button
                type="button"
                onClick={() => {setCriticalOnly((value) => !value); if(tab==="policies")setPolicyView("school");}}
                className={`rounded-xl border px-3 py-2.5 text-xs font-black transition ${
                  criticalOnly
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-600 hover:border-brand-300"
                }`}
              >
                {criticalOnly ? "Required items still missing" : "Show required items still missing"}
              </button>
            )}
            <label className="relative block min-w-0 sm:w-80 lg:w-96">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => { setQuery(event.target.value); setFocusedProcessId(""); setPolicyPage(1); }}
                placeholder="Search code, title, system or owner"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Sort library
              <select aria-label="Sort library" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="mt-1 block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-950">
                <option value="default">Default order</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
              </select>
            </label>
          </div>
        </section>

        {tab === "policies" && requiredOnly && <p className="text-sm font-bold">Required for me · <button type="button" className="underline" onClick={() => setRequiredOnly(false)}>Show all policies</button></p>}
        {tab === "policies" && (
          <section className="space-y-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">Policy Register</p>
              <h2 className="mt-2 text-2xl font-black">Policy Centre</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Only an approved active version is authoritative. Open an active policy, read it and select “Acknowledge policy” at the bottom. Teachers can acknowledge published policies while an additional position is pending. Unpublished policies must first be approved by school leadership.
              </p>
            </div>

            {library.operatingRoleCodes.some((code) => ["VISION_CUSTODIAN", "SCHOOL_CUSTODIAN", "SCHOOL_GUARDIAN", "ACADEMIC_INSPECTOR", "SKILL_INSPECTOR", "SECTIONAL_PROMOTER"].includes(code)) && (
              <PolicyGovernance organisationId={organisationId} policies={library.policies} onPublished={setLibrary} initialEditId={initialEditId} view={policyView} onViewChange={(next)=>{setPolicyView(next);setQuery("");setCategory("");setRequiredOnly(false);setCriticalOnly(false);setPolicyStatus("all");setPolicyPage(1);}} query={query} />
            )}
            {(!canEditDocuments || policyView==="school") && <>
            <h3 className="text-lg font-black">My School Policies</h3>
            {library.operatingRoleCodes.some(code => ["SCHOOL_CUSTODIAN","SCHOOL_GUARDIAN"].includes(code)) && <PolicyArchives organisationId={organisationId} />}

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-bold">Policy status
                  <select value={policyStatus} onChange={(e) => {setPolicyStatus(e.target.value as typeof policyStatus); setPolicyPage(1);}} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    <option value="all">All policies</option><option value="published">Published</option><option value="unpublished">Not yet published</option><option value="review_due">Review due ({library.policies.filter(reviewDue).length})</option><option value="unacknowledged">My required acknowledgements</option>
                  </select>
                </label>
                <label className="text-sm font-bold">Category
                  <select value={category} onChange={(e) => {setCategory(e.target.value); setPolicyPage(1);}} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    <option value="">All categories</option>{categoryOptions.map((item) => <option value={item} key={item}>{readable(item)}</option>)}
                  </select>
                </label>
                <label className="text-sm font-bold">Show per page
                  <select value={policyPageSize} onChange={(e) => {setPolicyPageSize(Number(e.target.value)); setPolicyPage(1);}} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    {[10,20,50].map((size) => <option value={size} key={size}>{size}</option>)}
                  </select>
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>{policies.length} matching policies · {library.summary.activePolicyDocuments} published in school</span>
                <button type="button" onClick={() => { setQuery(""); setRequiredOnly(false); setCriticalOnly(false); setCategory(""); setPolicyStatus("all"); setPolicyPage(1); }} className="min-h-11 rounded-xl border border-slate-200 px-3 font-bold text-brand-800">Clear filters</button>
              </div>
            </div>
            {!policies.length && <p className="rounded-2xl border border-dashed bg-white p-5 text-sm text-slate-600">{schoolPolicies.length ? "No policies match these filters." : "No adopted policies yet. Choose a template from the KAEC Policy Library or create your own."}</p>}
            {visiblePolicies.map((policy) => (
              <div key={policy.id} className="space-y-2">
                {reviewDue(policy) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">Policy review due · {policy.activeVersion?.reviewDate}</p>}
                {canEditDocuments && (
                  <div className="flex justify-end">
                    <Link href={`/khpos/${organisationId}/library?tab=policies&q=${encodeURIComponent(policy.code)}&edit=${policy.id}`} className="rounded-full border border-brand-300 bg-brand-50 px-4 py-2 text-xs font-black text-brand-800">
                      {policy.activeVersion ? "Edit / create approved revision" : "Edit / complete draft"}
                    </Link>
                  </div>
                )}
                <PolicyDocument
                  organisationId={organisationId}
                  policy={policy}
                  busyVersionId={busyVersionId}
                  onAcknowledge={acknowledge}
                  initiallyOpen={initialQuery.trim().toLowerCase() === policy.code.toLowerCase()}
                />
              </div>
            ))}
            {policyPageCount > 1 && <nav aria-label="Policy pages" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-white p-3 text-sm">
              <button type="button" disabled={visiblePage === 1} onClick={() => setPolicyPage(visiblePage - 1)} className="min-h-11 rounded-xl border px-4 font-bold disabled:opacity-50">Previous</button>
              <span>Page {visiblePage} of {policyPageCount}</span>
              <button type="button" disabled={visiblePage === policyPageCount} onClick={() => setPolicyPage(visiblePage + 1)} className="min-h-11 rounded-xl border px-4 font-bold disabled:opacity-50">Next</button>
            </nav>}
            </>}
          </section>
        )}

        {tab === "processes" && (
          <section>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">Process Register</p>
              <h2 className="mt-2 text-2xl font-black">How your school operates</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Registered processes become authoritative only after a school leader drafts them, a different leader reviews them, and every governing policy is already active.
              </p>
            </div>

            {library.operatingRoleCodes.some((code) => ["VISION_CUSTODIAN", "SCHOOL_CUSTODIAN", "SCHOOL_GUARDIAN", "ACADEMIC_INSPECTOR", "SKILL_INSPECTOR", "SECTIONAL_PROMOTER"].includes(code)) && (
              <div className="mt-6">
                <ProcessGovernance organisationId={organisationId} processes={processes} onPublished={setLibrary} initialEditId={initialEditId} />
              </div>
            )}

            {focusedProcessId && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 p-4 text-sm"><p>Showing the selected process. {processes.length===0?"It may no longer be available to your account.":processes[0]?.activeVersion ? "Its current published document is expanded below." : "This process has no published document yet. Its registered details are shown below."}</p><Link href={`/khpos/${organisationId}/library?tab=processes`} className="inline-flex min-h-12 items-center rounded-xl border border-brand-300 px-4 py-3 font-bold text-brand-800">Show all processes</Link></div>}
            <div className="mt-6 space-y-4">
              {processes.length ? (
                <RecordPagination items={processes} renderItem={(process) => (
                  <div key={process.id} id={`library-process-${process.id}`} tabIndex={-1} className="scroll-mt-36 space-y-2">
                    {canEditDocuments && <div className="flex justify-end">
                      <Link href={`/khpos/${organisationId}/library?tab=processes&q=${encodeURIComponent(process.code)}&edit=${process.id}`} className="rounded-full border border-brand-300 bg-brand-50 px-4 py-2 text-xs font-black text-brand-800">
                        {process.activeVersion ? "Edit / create approved revision" : "Edit / complete draft"}
                      </Link>
                    </div>}
                    <ProcessDocument process={process} organisationId={organisationId} defaultOpen={focusedProcessId === process.id || query.trim().toLowerCase() === process.code.toLowerCase()} />
                  </div>
                )} />
              ) : (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm leading-6 text-slate-600">
                  No process matches this search.
                </div>
              )}
            </div>
          </section>
        )}

        {tab === "tools" && (
          <section>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">Work tools</p>
              <h2 className="mt-2 text-2xl font-black">Choose the right tool for your work</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Find out when to use each tool, what to record and where to do the work. Open a guide below, then follow its link to the right work area. You do not fill in or submit forms on this page.
              </p>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {<RecordPagination items={tools} renderItem={(tool) => (
                <details
                  key={tool.id}
                  className="group rounded-3xl border border-slate-200 bg-white shadow-sm open:shadow-md"
                >
                  <summary className="cursor-pointer list-none p-6">
                    <div className="flex items-start justify-between gap-3">
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-black text-brand-800">
                        {tool.code}
                      </span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize text-slate-600">
                        {readable(tool.toolType)}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-black">{tool.name}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {tool.purpose}
                    </p>
                    <p className="mt-4 text-xs font-black text-brand-700 group-open:hidden">
                      How to use this tool
                    </p>
                    <p className="mt-4 hidden text-xs font-black text-brand-700 group-open:block">
                      Close tool guide
                    </p>
                  </summary>
                  <div className="border-t border-slate-100 px-6 pb-6 pt-5">
                    <ToolUsageGuide tool={tool} organisationId={organisationId} processes={library.processes} />
                  </div>
                </details>
              )} />}
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <BookOpen className="size-5" />
            </span>
            <div>
              <h2 className="text-xl font-black">Transformation Playbooks remain intact</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Find your school’s approved policies, step-by-step procedures and forms here. Improvement guides are under School improvement.
              </p>
              <Link
                href={`/khpos/${organisationId}/playbooks`}
                className="mt-4 inline-flex items-center gap-2 text-sm font-black text-brand-700"
              >
                Open Transformation Playbooks →
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
