"use client";

import { ActionFeedback } from "./ActionFeedback";

import { useEffect, useMemo, useState } from "react";
import { canReviewSchoolControl, schoolControlReviewer } from "@/lib/khpos/ops/school-governance";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { KhposOpsLibrary, KhposOpsPolicy } from "@/lib/khpos/ops/library";
import type { PolicyBaseline } from "@/lib/khpos/ops/baselines";
import { FamilyPolicyPublication, type Publication } from "./FamilyPolicyPublication";
import { BookOpen, FileCheck2, Files, Users } from "lucide-react";

export type PolicyCentreView = "templates" | "school" | "approval" | "family";
import { PolicyMaintenance } from "./PolicyMaintenance";
import { PolicySourceFiles } from "./PolicySourceFiles";

type Revision = {
  id: string; policy_id: string; version: number; status: string;
  purpose: string; scope: string; effective_date: string | null; review_date: string | null;
  author_id: string | null; author_role_codes: string[]; review_note: string | null;
  draft_source?: "human" | "ai_starter" | "kaec_baseline"; draft_model?: string | null;
  principles: string[]; policy_statements: string[]; roles_responsibilities: string[];
  rules: string[]; exceptions: string[]; escalation: string[]; records_evidence: string[];
};
type SchoolRole = { id: string; code: string; title: string };
type PolicyRole = { policy_id: string; role_id: string; requirement_type: "mandatory" | "reference" };
const categories = [
  ["GOV", "Governance and decision-making"], ["FIN", "Finance and fees"],
  ["OPS", "Operations, safety and facilities"], ["PAR", "Parents and partnerships"],
  ["SAF", "Safeguarding and welfare"], ["CUL", "Learner conduct and culture"],
  ["EVT", "Events and programmes"], ["ACD", "Academic and assessment"],
  ["PEO", "Staff and employment"], ["HPD", "Human potential development"],
  ["LPI", "Learner progress and intervention"], ["IPA", "Institutional performance"],
] as const;

type Field = "principles" | "policy_statements" | "roles_responsibilities" | "rules" | "exceptions" | "escalation" | "records_evidence";
function dateForSchool(yearOffset = 0) {
  const date = new Date();
  date.setFullYear(date.getFullYear() + yearOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const fields: { key: Field; label: string; api: string }[] = [
  { key: "principles", label: "Principles", api: "principles" },
  { key: "policy_statements", label: "Policy statements", api: "policyStatements" },
  { key: "roles_responsibilities", label: "Roles and responsibilities", api: "rolesResponsibilities" },
  { key: "rules", label: "Rules and requirements", api: "rules" },
  { key: "exceptions", label: "Exceptions", api: "exceptions" },
  { key: "escalation", label: "Escalation", api: "escalation" },
  { key: "records_evidence", label: "Records and evidence", api: "recordsEvidence" },
];

export function PolicyGovernance({ organisationId, policies, onPublished, initialEditId = "", view, onViewChange, query = "" }: {
  organisationId: string; policies: KhposOpsPolicy[]; onPublished: (library: KhposOpsLibrary) => void;
  initialEditId?: string;
  view: PolicyCentreView;
  onViewChange: (view: PolicyCentreView) => void;
  query?: string;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [versions, setVersions] = useState<Revision[]>([]);
  const [baselines, setBaselines] = useState<Record<string, PolicyBaseline>>({});
  const [userId, setUserId] = useState("");
  const [roleCodes, setRoleCodes] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [schoolRoles, setSchoolRoles] = useState<SchoolRole[]>([]);
  const [policyRoles, setPolicyRoles] = useState<PolicyRole[]>([]);
  const [roleSelection, setRoleSelection] = useState<{ policyId: string; ids: string[] } | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newOwner, setNewOwner] = useState("School Guardian");
  const [newCategory, setNewCategory] = useState("GOV");
  const [newPriority, setNewPriority] = useState("C1");
  const [purpose, setPurpose] = useState("");
  const [scope, setScope] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [sections, setSections] = useState<Record<Field, string>>({
    principles: "", policy_statements: "", roles_responsibilities: "", rules: "",
    exceptions: "", escalation: "", records_evidence: "",
  });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [baselineLoaded, setBaselineLoaded] = useState(false);
  const [catalogueReady, setCatalogueReady] = useState(false);
  const [publications, setPublications] = useState<Publication[] | null>(null);
  const [publicationError, setPublicationError] = useState(false);
  const [catalogueLimit, setCatalogueLimit] = useState(20);
  const [catalogueCategory, setCatalogueCategory] = useState("");
  const [libraryMode,setLibraryMode] = useState<"available"|"reference">("available");
  const adopted = (item: KhposOpsPolicy) => item.adopted ?? Boolean(item.activeVersion || item.code.includes("-CUSTOM-"));
  const policy = policies.find((item) => item.id === selected);
  const current = versions.find((item) => item.policy_id === selected && ["draft", "in_review"].includes(item.status));
  const adoptingTemplate = Boolean(policy && !adopted(policy) && baselineLoaded);
  const policyOptions = useMemo(
    () =>
      policies
        .filter(item => item.adopted ?? Boolean(item.activeVersion || item.code.includes("-CUSTOM-")))
        .map((item) => {
          const revision = versions.find(
            (version) =>
              version.policy_id === item.id &&
              ["draft", "in_review"].includes(version.status),
          );
          const state =
            revision?.status === "in_review" && revision.author_id !== userId
              ? "REVIEW"
              : revision?.status === "draft" && revision.author_id === userId
                ? "YOUR DRAFT"
                : revision?.status === "in_review"
                  ? "IN REVIEW"
                  : !item.activeVersion
                    ? "MISSING"
                    : "ACTIVE";
          const rank =
            state === "REVIEW"
              ? 0
              : state === "YOUR DRAFT"
                ? 1
                : state === "IN REVIEW"
                  ? 2
                  : state === "MISSING" && item.priority === "C0"
                    ? 3
                    : state === "MISSING"
                      ? 4
                      : 5;
          return { item, state, rank };
        })
        .sort(
          (a, b) =>
            a.rank - b.rank ||
            a.item.priority.localeCompare(b.item.priority) ||
            a.item.code.localeCompare(b.item.code),
        ),
    [policies, versions, userId],
  );
  const canConfigure = roleCodes.some((code) => ["SCHOOL_CUSTODIAN", "SCHOOL_GUARDIAN"].includes(code));
  const isCustom = Boolean(policy?.code.includes("-CUSTOM-"));
  const history = versions.filter((item) => item.policy_id === selected);
  const roleConfigurationSaved = policyRoles.some((item) => item.policy_id === selected);
  const canConfigureCurrent = isCustom && canConfigure && !history.length && policy?.status === "registered";
  const savedRequiredRoleIds = policyRoles.filter((item) => item.policy_id === selected && item.requirement_type === "mandatory").map((item) => item.role_id);
  const requiredRoleIds = roleSelection?.policyId === selected ? roleSelection.ids : savedRequiredRoleIds;
  const rolesDirty = requiredRoleIds.length !== savedRequiredRoleIds.length || requiredRoleIds.some((id) => !savedRequiredRoleIds.includes(id));
  const canDraftCurrent = !isCustom || (roleConfigurationSaved && !rolesDirty);
  function setRequiredRoleIds(next: string[] | ((ids: string[]) => string[])) {
    setRoleSelection({ policyId: selected, ids: typeof next === "function" ? next(requiredRoleIds) : next });
  }
  const canReviewCurrent = Boolean(current && policy && canReviewSchoolControl({
    critical: policy.priority === "C0",
    status: current.status,
    authorId: current.author_id,
    reviewerId: userId,
    authorRoleCodes: current.author_role_codes,
    reviewerRoleCodes: roleCodes,
  }));

  function approvalRoute() {
    if (!policy || !current) return "";
    return schoolControlReviewer(policy.priority === "C0", current.author_role_codes);
  }

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const response = await fetch(`/api/khpos/ops/library/${organisationId}/governance`, {
        headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store",
      });
      const body = await response.json();
      if (alive) {
        if (response.ok) {
          setVersions(body.versions ?? []);
          setSchoolRoles(body.roleOptions ?? []);
          setPolicyRoles(body.customPolicyRoles ?? []);
          setBaselines(body.baselines ?? {});
          setRoleCodes(body.library?.operatingRoleCodes ?? []);
          setUserId(data.session.user.id);
          setCatalogueReady(true);
          if (body.library) onPublished(body.library);
          if (initialEditId && policies.some((item) => item.id === initialEditId)) {
            choose(initialEditId, body.versions ?? [], body.baselines ?? {});
          }
        }
        else setError(body.error ?? "Policy revisions could not be loaded.");
      }
    }).catch(() => { if (alive) setError("Policy revisions could not be loaded."); });
    return () => { alive = false; };
  }, [organisationId, supabase, initialEditId]);

  useEffect(() => {
    if (!canConfigure || !supabase) return;
    let alive = true;
    void supabase.auth.getSession().then(async ({data}) => {
      if (!data.session) throw new Error("Session ended");
      const response = await fetch(`/api/khpos/ops/family-policies/${organisationId}`, {headers:{Authorization:`Bearer ${data.session.access_token}`},cache:"no-store"});
      if (!response.ok) throw new Error("Publication unavailable");
      const result = await response.json() as {publications: Publication[]};
      if (alive) {setPublications(result.publications);setPublicationError(false);}
    }).catch(() => {if(alive)setPublicationError(true);});
    return () => {alive=false;};
  }, [canConfigure, supabase, organisationId]);

  function choose(id: string, availableVersions = versions, availableBaselines = baselines, useTemplate = false) {
    setSelected(id); setRoleSelection(null); setError(""); setMessage("");
    const revision = availableVersions.find((item) => item.policy_id === id && ["draft", "in_review"].includes(item.status));
    const active = policies.find((item) => item.id === id)?.activeVersion;
    const baseline = useTemplate ? availableBaselines[id] : undefined;
    const source = useTemplate && baseline && !policies.find(item => item.id === id)?.adopted ? undefined : revision ?? (useTemplate && baseline ? undefined : active);
    const useBaseline = !source && Boolean(baseline);
    setBaselineLoaded(useBaseline);
    setPurpose(source?.purpose ?? baseline?.purpose ?? "");
    setScope(source?.scope ?? baseline?.scope ?? "");
    setEffectiveDate(useBaseline ? dateForSchool() : revision?.effective_date ?? active?.effectiveDate ?? "");
    setReviewDate(useBaseline ? dateForSchool(1) : revision?.review_date ?? active?.reviewDate ?? "");
    setSections({
      principles: (source?.principles ?? baseline?.principles ?? []).join("\n"),
      policy_statements: ((useBaseline ? undefined : revision?.policy_statements) ?? (useBaseline ? undefined : active?.policyStatements) ?? baseline?.policyStatements ?? []).join("\n"),
      roles_responsibilities: ((useBaseline ? undefined : revision?.roles_responsibilities) ?? (useBaseline ? undefined : active?.rolesResponsibilities) ?? baseline?.rolesResponsibilities ?? []).join("\n"),
      rules: (source?.rules ?? baseline?.rules ?? []).join("\n"),
      exceptions: (source?.exceptions ?? baseline?.exceptions ?? []).join("\n"),
      escalation: (source?.escalation ?? baseline?.escalation ?? []).join("\n"),
      records_evidence: ((useBaseline ? undefined : revision?.records_evidence) ?? (useBaseline ? undefined : active?.recordsEvidence) ?? baseline?.recordsEvidence ?? []).join("\n"),
    });
  }

  async function configure(action: "register" | "configure_roles") {
    if (!supabase || busy || !canConfigure) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Your session ended. Sign in again.");
      const input = action === "register"
        ? { name: newName, ownerLabel: newOwner, category: newCategory, priority: newPriority }
        : { requiredRoleIds };
      const response = await fetch(`/api/khpos/ops/library/${organisationId}/governance`, {
        method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action, policyId: selected, input }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error ?? "Policy configuration failed.");
      setVersions(body.versions ?? []);
      setBaselines(body.baselines ?? {});
      setSchoolRoles(body.roleOptions ?? []);
      setPolicyRoles(body.customPolicyRoles ?? []);
      setRoleCodes(body.library?.operatingRoleCodes ?? roleCodes);
      if (body.library) onPublished(body.library);
      if (action === "register") {
        choose(body.registeredPolicyId, body.versions ?? [], body.baselines ?? {});
        setNewName(""); setRegisterOpen(false);
        onViewChange("school");
        setMessage("Policy registered. Select acknowledgement roles before creating its first draft.");
      } else {
        setRoleSelection(null);
        setMessage("Role requirements saved. The policy is still unpublished; draft and submit it for approval.");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Policy configuration failed."); }
    finally { setBusy(false); }
  }

  async function act(action: "save" | "submit" | "return" | "approve") {
    if (!supabase || !policy || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Your session ended. Sign in again.");
      const input = action === "save" ? {
        ...(current ? { versionId: current.id } : {}), ...(adoptingTemplate ? {adoptTemplate:true} : {}), purpose, scope, effectiveDate, reviewDate,
        ...Object.fromEntries(fields.map(({ key, api }) => [api, sections[key].split("\n").map((s) => s.trim()).filter(Boolean)])),
      } : { versionId: current?.id, note };
      const response = await fetch(`/api/khpos/ops/library/${organisationId}/governance`, {
        method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ policyId: policy.id, action, input }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Policy action failed.");
      setVersions(body.versions ?? []);
      setSchoolRoles(body.roleOptions ?? []);
      setPolicyRoles(body.customPolicyRoles ?? []);
      setBaselines(body.baselines ?? baselines);
      setRoleCodes(body.library?.operatingRoleCodes ?? roleCodes);
      setBaselineLoaded(false);
      if (body.library) onPublished(body.library);
      setMessage(action === "approve" ? "Approved and published. Staff acknowledgement now applies to this version." :
        action === "submit" ? "Submitted for independent review." : action === "return" ? "Returned to the author with your note." : "Draft saved.");
      setNote("");
      if (action === "approve" || action === "return" || (action==="save" && adoptingTemplate)) onViewChange("school");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Policy action failed."); }
    finally { setBusy(false); }
  }

  const matching = (item: KhposOpsPolicy) => (!query.trim() || `${item.code} ${item.name} ${item.operatingSystem} ${item.ownerLabel}`.toLowerCase().includes(query.trim().toLowerCase())) && (!catalogueCategory || item.operatingSystem === catalogueCategory);
  const templateOrder = ["CUL","SAF","ACD","LPI","HPD","PAR","FIN","PEO","GOV","OPS","IPA","EVT"];
  const rankTemplate = (item: KhposOpsPolicy) => {const rank=templateOrder.indexOf(item.code.split("-")[0]);return rank<0?templateOrder.length:rank;};
  const templates = policies.filter(item => !item.code.includes("-CUSTOM-") && Boolean(baselines[item.id]?.source?.startsWith("KNS approved policy "))).sort((a,b)=>Number(Boolean(baselines[b.id]?.source))-Number(Boolean(baselines[a.id]?.source)) || rankTemplate(a)-rankTemplate(b) || a.code.localeCompare(b.code));
  const available = templates.filter(item=>!adopted(item));
  const adoptedPolicies = policies.filter(adopted);
  const pending = policies.filter(item => versions.some(v => v.policy_id === item.id && v.status === "in_review"));
  const publicationFor = (item: KhposOpsPolicy) => publications?.find(p => p.versionId === item.activeVersion?.id);
  const isShared = (item: KhposOpsPolicy) => {const p=publicationFor(item);return Boolean(p && (p.parents !== "hidden" || p.learners !== "hidden"));};
  const approved = policies.filter(item => item.activeVersion && item.status === "active");
  const shared = approved.filter(isShared);
  const familyItems = [...approved].sort((a,b)=>Number(isShared(b))-Number(isShared(a)) || a.name.localeCompare(b.name));
  const catalogue = (view === "templates" ? (libraryMode === "reference" ? templates : available) : view === "approval" ? pending : view === "family" ? familyItems : []).filter(matching);
  const modes = {hidden:"Not shared",read:"Read only",acknowledge:"Read and acknowledge"};
  const categoriesInSchool = [...new Set(policies.map(item=>item.operatingSystem))].sort();
  const sectionsNav = [
    {id:"templates" as const,label:"KAEC Policy Library",hint:"Available templates and master references",icon:BookOpen,count:catalogueReady?available.length:null},
    {id:"school" as const,label:"My School Policies",hint:"Drafts, approved policies and archive",icon:Files,count:catalogueReady?adoptedPolicies.length:null},
    {id:"approval" as const,label:"Awaiting Approval",hint:"Review submitted revisions",icon:FileCheck2,count:catalogueReady?pending.length:null},
    ...(canConfigure?[{id:"family" as const,label:"Published to Parents & Learners",hint:"Share approved versions on KSI",icon:Users,count:publications?shared.length:null}]:[]),
  ];
  function openPolicy(item: KhposOpsPolicy, useTemplate = false) {
    if(busy)return;
    if(selected && view!=="family" && !window.confirm("Open another policy? Unsaved edits will not be kept."))return;
    choose(item.id,versions,baselines,useTemplate);
    window.requestAnimationFrame(()=>document.getElementById("policy-centre-editor")?.scrollIntoView({behavior:"smooth",block:"start"}));
  }
  function changeView(next: PolicyCentreView) {
    if(busy||view===next)return;
    if(selected && view!==next && !window.confirm("Switch sections? Unsaved edits will not be kept."))return;
    choose("");
    setCatalogueLimit(20);setCatalogueCategory("");setLibraryMode("available");onViewChange(next);
  }

  return <section className="rounded-3xl border border-brand-200 bg-white p-4 shadow-sm sm:p-7">
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={""} onDismiss={() => { setError(""); }} />
    <h3 className="text-xl font-black">Policy Centre workspace</h3>
    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="Policy Centre sections">
      {sectionsNav.map(({id,label,hint,icon:Icon,count})=><button key={id} type="button" aria-pressed={view===id} disabled={busy} onClick={()=>changeView(id)} className={`min-w-0 rounded-2xl border p-4 text-left transition ${view===id?"border-brand-700 bg-brand-50 ring-1 ring-brand-700":"border-slate-200 bg-white hover:border-brand-400"}`}><div className="flex items-center justify-between gap-2"><Icon className="size-5 shrink-0 text-brand-700"/>{count!==null&&<span className="text-xl font-black tabular-nums">{count}</span>}</div><p className="mt-2 break-words text-sm font-black">{label}</p><p className="mt-1 text-xs text-slate-600">{hint}</p></button>)}
    </div>
    {view!=="school" && <section className="mt-5 space-y-3" aria-label="Policy catalogue">
      <h4 className="text-lg font-black">{sectionsNav.find(item=>item.id===view)?.label}</h4>
      <p className="text-sm text-slate-600">{view==="templates"?"Choose an available template and save your school draft to adopt it. Adopted policies remain in My School Policies. The master library remains a read-only reference for every school.":view==="approval"?"Review the submitted revision. Only its designated independent approver may approve or return it.":"Choose an approved policy to preview and manage its parent and learner audiences. Only the School Custodian can save publication settings."}</p>
      {view==="family"&&publicationError&&<p role="alert" className="text-sm font-bold text-red-700">Sharing status could not be loaded. Open an approved policy to retry its settings.</p>}
      {!catalogueReady?<p role="status" aria-live="polite" className="text-sm text-slate-600">Retrieving policy records.</p>:<>
        <label className="block text-sm font-bold">Filter by category<select value={catalogueCategory} onChange={e=>{setCatalogueCategory(e.target.value);setCatalogueLimit(20);}} className="mt-1 w-full rounded-xl border bg-white p-3 sm:max-w-sm"><option value="">All categories</option>{categoriesInSchool.map(category=><option key={category} value={category}>{category.replaceAll("_"," ")}</option>)}</select></label>
        {view==="templates"&&<div className="grid gap-2 sm:grid-cols-2"><button type="button" aria-pressed={libraryMode==="available"} onClick={()=>{setLibraryMode("available");setCatalogueLimit(20);}} className="min-h-11 rounded-xl border p-3 text-left text-sm font-bold">Available templates · {available.length}</button><button type="button" aria-pressed={libraryMode==="reference"} onClick={()=>{setLibraryMode("reference");setCatalogueLimit(20);}} className="min-h-11 rounded-xl border p-3 text-left text-sm font-bold">Master library · {templates.length}</button><p className="text-xs text-slate-600 sm:col-span-2">Current master release: 3 December 2026. Review new standards before applying a school revision.</p></div>}
        <p className="text-xs font-bold text-slate-600">{catalogue.length} matching policies{view==="templates"&&` · ${available.length} available · ${templates.length} master references`}</p>
        {!catalogue.length&&<p className="rounded-xl border border-dashed p-4 text-sm text-slate-600">{view==="approval"?"No submitted revisions match this filter.":view==="family"?"No approved policies match this filter. Approve a school draft first.":available.length===0&&libraryMode==="available"?"All current templates have been adopted. Browse the master library for reference or manage your school policies.":"No templates match this filter."}</p>}
        <div className="grid gap-3 lg:grid-cols-2">
          {catalogue.slice(0,catalogueLimit).map(item=>{
            const revision=versions.find(v=>v.policy_id===item.id&&["draft","in_review"].includes(v.status));
            const publication=publicationFor(item);
            const baseline=baselines[item.id];
            return <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600"><span>{item.code}</span>{view==="templates"&&baseline?.source&&<span className="rounded-full bg-brand-50 px-2 py-1 text-brand-800">KAEC master standard</span>}<span>{!adopted(item)?"Not yet adopted":revision?.status==="in_review"?"Awaiting approval":revision?.status==="draft"?"Draft in progress":item.activeVersion?"Adopted · approved":"Adopted"}</span></div>
              <h5 className="break-words font-black">{item.name}</h5>
              {view==="templates"&&<><p className="text-sm text-slate-700">{baseline?.purpose}</p>{baseline?.source&&<p className="text-xs text-slate-600">Source: {baseline.source}</p>}</>}
              {view==="approval"&&revision&&<p className="text-sm text-slate-600">Version {revision.version} · {schoolControlReviewer(item.priority==="C0",revision.author_role_codes)} review required</p>}
              {view==="family"&&<p className="text-sm text-slate-700">{publications?`Parents: ${modes[publication?.parents??"hidden"]} · Learners: ${modes[publication?.learners??"hidden"]}`:"Sharing status unavailable"}</p>}
              {view==="templates"&&libraryMode==="reference"&&baseline?<details className="rounded-xl border p-3 text-sm"><summary className="cursor-pointer font-bold">Read master policy</summary><div className="mt-3 space-y-2 break-words"><p><b>Purpose:</b> {baseline.purpose}</p><p><b>Scope:</b> {baseline.scope}</p>{fields.map(({key,label,api})=><div key={key}><b>{label}:</b><ul className="list-disc pl-5">{(baseline[api as keyof PolicyBaseline] as string[]).map((line,i)=><li key={i}>{line}</li>)}</ul></div>)}</div></details>:<button type="button" disabled={busy} onClick={()=>openPolicy(item,view==="templates"&&!adopted(item))} className="mt-auto min-h-11 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white disabled:opacity-50">{view==="templates"?"Adopt template":view==="approval"?"Review revision":isShared(item)?"Manage family publication":"Share with families"}</button>}
            </article>;
          })}
        </div>
        {catalogue.length>catalogueLimit&&<button type="button" onClick={()=>setCatalogueLimit(n=>n+20)} className="min-h-11 rounded-xl border px-4 text-sm font-bold">Show more policies</button>}
      </>}
    </section>}
    {view==="family"&&policy?.activeVersion&&canConfigure&&<div id="policy-centre-editor" className="mt-5 scroll-mt-24 space-y-3"><h4 className="font-black">{policy.name}</h4><FamilyPolicyPublication key={policy.activeVersion.id} organisationId={organisationId} policy={policy} onSaved={setPublications}/></div>}
    {view!=="family"&&(view==="school"||policy)&&<div id="policy-centre-editor" className="mt-5 scroll-mt-24 space-y-2">
    <h3 className="text-lg font-black">Policy drafting and approval</h3>
    <p className="mt-2 text-sm text-slate-600">Edit your own saved draft here, or start a new version of an approved policy. Published policy text is preserved until a different authorised leader approves the revision.</p>
    <p className="mt-2 text-sm text-slate-600">School leaders draft and a different authorised leader reviews. If the School Custodian authors a critical C0 policy, the School Guardian becomes the independent co-approver; if another leader authors it, the School Custodian approves. Approval happens here in the School library.</p>
    {canConfigure && view==="school" && <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50 p-4">
      <button type="button" onClick={() => setRegisterOpen((value) => !value)} aria-expanded={registerOpen} className="min-h-11 rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white">
        {registerOpen ? "Close new policy form" : "+ Create a school policy"}
      </button>
      {registerOpen && <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold sm:col-span-2">Policy title<input maxLength={160} value={newName} onChange={(e) => setNewName(e.target.value)} className="mt-1 w-full rounded-xl border bg-white p-3" placeholder="e.g. Mobile phone policy" /></label>
        <label className="text-sm font-bold">Category<select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="mt-1 w-full rounded-xl border bg-white p-3">{categories.map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label>
        <label className="text-sm font-bold">Priority<select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} className="mt-1 w-full rounded-xl border bg-white p-3"><option value="C0">Critical</option><option value="C1">Important</option><option value="C2">Supporting</option></select></label>
        <label className="text-sm font-bold sm:col-span-2">Responsible role<input maxLength={100} value={newOwner} onChange={(e) => setNewOwner(e.target.value)} className="mt-1 w-full rounded-xl border bg-white p-3" /></label>
        <p className="text-sm text-slate-600 sm:col-span-2">Registration creates a record only. You can then draft the policy or adapt a KAEC category template; independent approval is required before publication.</p>
        <button type="button" disabled={busy || newName.trim().length < 3 || newOwner.trim().length < 3} onClick={() => void configure("register")} className="min-h-11 rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">Register policy</button>
      </div>}
    </div>}
    {view==="school"&&<label className="mt-5 block text-sm font-bold">Policy to work on
      <select className="mt-2 w-full rounded-xl border p-3" value={selected} onChange={(event) => choose(event.target.value)}>
        <option value="">Select a registered policy</option>
        {policyOptions.map(({ item, state }) => (
          <option value={item.id} key={item.id}>
            [{state}] {item.code} · {item.name} ({item.priority})
          </option>
        ))}
      </select>
    </label>}
    {policy && <div className="mt-5 space-y-4">
      <p className="text-sm font-semibold">{current ? `Revision v${current.version}: ${current.status.replaceAll("_", " ")}` : policy.activeVersion ? "Approved policy: create a new revision without overwriting the published version" : "Start a new school draft"}</p>
      {isCustom && !history.length && <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <h4 className="font-bold">Staff acknowledgement</h4>
        <p className="mt-1 text-sm text-slate-600">Published school policies are readable by school staff. Choose which current roles must acknowledge this policy; other current roles may acknowledge it voluntarily.</p>
        {canConfigureCurrent ? <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {schoolRoles.map((role) => <label key={role.id} className="flex min-h-11 items-center gap-2 rounded-xl border bg-white p-2 text-sm">
              <input type="checkbox" checked={requiredRoleIds.includes(role.id)} onChange={(event) => setRequiredRoleIds((ids) => event.target.checked ? [...new Set([...ids, role.id])] : ids.filter((id) => id !== role.id))} />
              <span>{role.title}</span>
            </label>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => setRequiredRoleIds(schoolRoles.map((role) => role.id))} className="min-h-11 rounded-xl border bg-white px-3 text-sm font-bold">Select all</button>
            <button type="button" disabled={busy} onClick={() => setRequiredRoleIds([])} className="min-h-11 rounded-xl border bg-white px-3 text-sm font-bold">Clear selection</button>
            <button type="button" disabled={busy || !schoolRoles.length} onClick={() => void configure("configure_roles")} className="min-h-11 rounded-xl bg-brand-700 px-3 text-sm font-bold text-white disabled:opacity-50">Save role requirements</button>
          </div>
        </> : <p className="mt-2 text-sm font-semibold">{roleConfigurationSaved ? "Requirements configured." : "Ask your School Custodian or School Guardian to configure requirements."}</p>}
        {(!roleConfigurationSaved || rolesDirty) && <p className="mt-2 text-sm font-semibold text-amber-800">Save the role requirements before creating a draft, even if acknowledgement is optional for everyone.</p>}
      </section>}
      {baselines[selected]?.source && !baselineLoaded && <p className="text-xs text-slate-600">Template sources: {baselines[selected].source}</p>}
      {!current && baselines[selected] && !baselineLoaded && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-slate-600">Write your own policy below, or start with the KAEC template. The published version will not change until a new revision is approved.</span>
          <button type="button" disabled={busy} className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
            onClick={() => {
              if (window.confirm("Load the KAEC template? This replaces unsaved text in this form.")) choose(selected, versions, baselines, true);
            }}>{baselines[selected]?.source ? "Use recovered KAEC handbook template" : "Use KAEC template"}</button>
        </div>
      )}
      {baselineLoaded && <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-slate-700">
        <p className="font-bold text-brand-900">KAEC baseline loaded</p>
        {baselines[selected]?.source && <p className="mt-1 text-xs font-semibold">Source: {baselines[selected].source}</p>}
        <p className="mt-1">Check and adapt this draft for your school before saving. A different authorised leader must approve it before it becomes an official policy.</p>
      </div>}
      {current?.draft_source === "kaec_baseline" && <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-slate-700">
        <p className="font-bold text-brand-900">KAEC baseline draft</p>
        <p className="mt-1">This draft starts from the KAEC standard. Its author must check and adapt it for the school. A different authorised leader must approve it.</p>
      </div>}
      {current?.draft_source === "ai_starter" && <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-slate-700">
        <p className="font-bold text-violet-900">AI-assisted starter draft</p>
        <p className="mt-1">This is a drafting aid only. Human editing and independent approval remain mandatory.</p>
      </div>}
      {current?.status === "in_review" && current.author_id === userId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Awaiting independent approval</p>
          <p className="mt-1">
            You authored this revision, so you cannot approve it yourself. <b>{approvalRoute()}</b> must open this same policy in <b>School library → Policy drafting and approval</b>, review the frozen draft, then approve or return it.
          </p>
        </div>
      )}
      {current?.status === "in_review" && current.author_id !== userId && !canReviewCurrent && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-bold">Independent approval is pending</p>
          <p className="mt-1">This revision requires <b>{approvalRoute()}</b>. Your current role may view the queue but is not the authorised approver for this revision.</p>
        </div>
      )}
      {current?.review_note && <p className="rounded-xl bg-amber-50 p-3 text-sm">Review note: {current.review_note}</p>}
      {canDraftCurrent && (adoptingTemplate || !current || (current.status === "draft" && current.author_id === userId)) && <div className="space-y-4">
        <label className="block text-sm font-bold">Purpose<textarea className="mt-1 w-full rounded-xl border p-3" rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></label>
        <label className="block text-sm font-bold">Where this applies<textarea className="mt-1 w-full rounded-xl border p-3" rows={3} value={scope} onChange={(e) => setScope(e.target.value)} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold">Effective date<input type="date" className="mt-1 w-full rounded-xl border p-3" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} /></label>
          <label className="text-sm font-bold">Review date<input type="date" className="mt-1 w-full rounded-xl border p-3" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></label>
        </div>
        {fields.map(({ key, label }) => <label key={key} className="block text-sm font-bold">{label} <span className="font-normal text-slate-500">(one statement per line)</span>
          <textarea className="mt-1 w-full rounded-xl border p-3" rows={3} value={sections[key]} onChange={(e) => setSections({ ...sections, [key]: e.target.value })} />
        </label>)}
        <button type="button" disabled={busy} onClick={() => void act("save")} className="rounded-full bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{adoptingTemplate ? "Adopt and save school draft" : "Save draft"}</button>
        {current && !adoptingTemplate && <button type="button" disabled={busy} onClick={() => void act("submit")} className="ml-2 rounded-full bg-brand-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Submit for review</button>}
      </div>}
      {canReviewCurrent && current && <div className="space-y-3 rounded-xl border border-amber-200 p-4">
        <p className="text-sm">Review the full draft above or in the fields below before approving. The author cannot approve their own version.</p>
        <div className="space-y-2 text-sm"><p><b>Purpose:</b> {current.purpose}</p><p><b>Applies to:</b> {current.scope}</p>
          {fields.map(({ key, label }) => <div key={key}><b>{label}:</b><ul className="list-disc pl-5">{current[key].map((line, index) => <li key={index}>{line}</li>)}</ul></div>)}
          <p><b>Effective:</b> {current.effective_date} · <b>Review:</b> {current.review_date}</p></div>
        <label className="block text-sm font-bold">Review note<textarea className="mt-1 w-full rounded-xl border p-3" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button type="button" disabled={busy || !note.trim()} onClick={() => void act("return")} className="rounded-full border px-5 py-3 text-sm font-bold disabled:opacity-50">Return with reason</button>
        <button type="button" disabled={busy} onClick={() => void act("approve")} className="ml-2 rounded-full bg-brand-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Approve and publish</button>
      </div>}
      {current && !adoptingTemplate && <PolicySourceFiles key={current.id} organisationId={organisationId} versionId={current.id} canUpload={current.status === "draft" && current.author_id === userId} />}
      {policy.activeVersion && !current && <PolicySourceFiles key={policy.activeVersion.id} organisationId={organisationId} versionId={policy.activeVersion.id} canUpload={false} />}
      {canConfigure && !current && <PolicyMaintenance key={policy.activeVersion?.id ?? policy.id} organisationId={organisationId} policy={policy} canArchive={roleCodes.includes("SCHOOL_CUSTODIAN")} onArchived={() => window.location.reload()} />}
      {policy.activeVersion && canConfigure && <FamilyPolicyPublication key={policy.activeVersion.id} organisationId={organisationId} policy={policy} onSaved={setPublications} />}
      {!adoptingTemplate && history.length > 0 && <details className="rounded-2xl border border-slate-200 p-4">
        <summary className="cursor-pointer font-bold">Revision history ({history.length})</summary>
        <div className="mt-3 space-y-2">
          {history.map((item) => <details key={item.id} className="rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Version {item.version} · {item.status.replaceAll("_", " ")} · review {item.review_date ?? "not set"}</summary>
            <div className="mt-3 space-y-2 break-words"><p><b>Purpose:</b> {item.purpose}</p><p><b>Scope:</b> {item.scope}</p>
              {fields.map(({key, label}) => <div key={key}><b>{label}</b><ul className="list-disc pl-5">{item[key].map((line, index) => <li key={index}>{line}</li>)}</ul></div>)}
              {item.review_note && <p><b>Review note:</b> {item.review_note}</p>}
            </div>
          </details>)}
        </div>
      </details>}
    </div>}
    </div>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-4 text-sm text-emerald-800">{message}</p>}
  </section>;
}
