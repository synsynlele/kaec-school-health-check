"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import { SchoolConnectionIds } from "../SchoolConnectionIds";
import { FamilyCommunications } from "./FamilyCommunications";
import { FamilySync } from "./FamilySync";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";
import { ActionFeedback } from "./ActionFeedback";
import type { FamilyDirectory, FamilyLink, FamilyParent } from "@/lib/khpos/ops/parents";

const relationships = ["mother", "father", "guardian", "other"];
const channels = ["phone", "whatsapp", "email", "in_person"];
const field = "mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base";
const button = "min-h-11 rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const blank = () => ({ id: "", name: "", campusId: "", email: "", phone: "", alternatePhone: "", preferredChannel: "phone", active: true, links: [] as FamilyLink[] });

export function FamilyDirectoryWorkspace({ organisationId }: { organisationId: string }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [directory, setDirectory] = useState<FamilyDirectory | null>(null);
  const [form, setForm] = useState(blank);
  const [query, setQuery] = useState("");
  const [campusFilter, setCampusFilter] = useState("");
  const [learnerQuery, setLearnerQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [consents,setConsents]=useState<Record<string,boolean>>({});
  async function attendanceConsent(parent:FamilyParent,learner:string,enabled:boolean|null){
    if(enabled===true&&!window.confirm("Confirm that this is the authorised parent email and the parent has agreed to attendance notices for this learner."))return;
    setBusy(true);setError("");
    try{const token=(await supabase?.auth.getSession())?.data.session?.access_token;if(!token)throw new Error("Sign in again.");const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"attendanceConsent",parent:parent.id,learner,enabled})});const result=await response.json();if(!response.ok)throw new Error(result.error);setConsents(old=>({...old,[parent.id+":"+learner]:result.enabled}));}catch(cause){setError(cause instanceof Error?cause.message:"Could not update attendance notices.");}finally{setBusy(false);}
  }
  const url = "/api/khpos/ops/family-directory/" + organisationId;
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const token = (await supabase?.auth.getSession())?.data.session?.access_token;
        if (!token) throw new Error("Sign in to continue.");
        const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Family directory unavailable.");
        if (current) setDirectory(result.directory);
      } catch (cause) { if (current) setError(cause instanceof Error ? cause.message : "Unable to load families."); }
    })();
    return () => { current = false; };
  }, [url, supabase]);
  const campuses = directory?.campuses ?? [];
  const manageable = campuses.filter(item => item.canManage);
  const learners = directory?.learners ?? [];
  const visible = (directory?.parents ?? []).filter(parent => parent.active !== showArchived
    && (!campusFilter || parent.campusId === campusFilter)
    && [parent.name, parent.email, parent.phone, ...parent.links.map(link => learners.find(l => l.id === link.learnerId)?.name)]
      .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const selectedLearners = learners.filter(l => l.campusId === form.campusId && l.name.toLowerCase().includes(learnerQuery.trim().toLowerCase()));
  function edit(parent?: FamilyParent) {
    setForm(parent ? { ...parent, email: parent.email ?? "", phone: parent.phone ?? "", alternatePhone: parent.alternatePhone ?? "",
      links: parent.links.filter(link => learners.some(l => l.id === link.learnerId)) } : { ...blank(), campusId: manageable.length === 1 ? manageable[0].id : "" });
    setFormOpen(true); setLearnerQuery(""); setNotice(""); setError("");
  }
  function toggleLearner(id: string) {
    setForm(old => ({ ...old, links: old.links.some(l => l.learnerId === id)
      ? old.links.filter(l => l.learnerId !== id)
      : [...old.links, { learnerId: id, relationship: "guardian", primaryContact: false, emergencyContact: false }] }));
  }
  function updateLink(id: string, patch: Partial<FamilyLink>) {
    setForm(old => ({ ...old, links: old.links.map(l => l.learnerId === id ? { ...l, ...patch } : l) }));
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Sign in to continue.");
      const response = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save parent.");
      setDirectory(result.directory); setForm(blank()); setFormOpen(false); setNotice("Parent record saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save parent."); }
    finally { setBusy(false); }
  }
  return <main className="khpos-interface-page mx-auto max-w-7xl space-y-5 px-4 py-6 text-slate-950 sm:px-6">
    <ActionFeedback busy={busy} error={error} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
    <header className="khpos-interface-card space-y-2 p-5">
      <h1 className="text-2xl font-black">Parent Directory</h1>
      <p className="text-sm text-slate-600">Register parents once and link each parent to their learners. A directory record does not issue a login or grant portal access.</p>
    </header>
    {!directory && !error && <LoadingScreen />}
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {directory && <>
      {manageable.length > 0 && <SchoolConnectionIds key={organisationId} school={organisationId} />}
      {manageable.length > 0 && <FamilySync school={organisationId} campuses={campuses} parents={directory.parents} onChanged={()=>void (async()=>{try{const token=(await supabase?.auth.getSession())?.data.session?.access_token;if(!token)return;const response=await fetch(url,{headers:{Authorization:"Bearer "+token},cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error);setDirectory(result.directory);}catch(cause){setError(cause instanceof Error?cause.message:"Could not refresh parents.");}})()}/> }
      {manageable.length > 0 && <details><summary className="cursor-pointer font-bold">Communications and meetings</summary><FamilyCommunications school={organisationId} directory={directory}/></details>}
      {manageable.length > 0 && <button type="button" onClick={() => edit()} disabled={busy} className={button}>Register parent</button>}
      {formOpen && <form onSubmit={save} className="khpos-interface-card grid min-w-0 gap-3 p-4 sm:p-6">
        <h2 className="text-lg font-bold">{form.id ? "Edit parent" : "Register parent"}</h2>
        <label className="text-sm font-semibold">Campus<select required disabled={busy || Boolean(form.id)} value={form.campusId} onChange={e => setForm(old => ({ ...old, campusId: e.target.value, links: [] }))} className={field}>
          <option value="">Choose campus</option>{manageable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-sm font-semibold">Parent or guardian name<input required maxLength={120} value={form.name} onChange={e => setForm(old => ({ ...old, name: e.target.value }))} className={field} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Phone<input type="tel" maxLength={32} value={form.phone} onChange={e => setForm(old => ({ ...old, phone: e.target.value }))} className={field} /></label>
          <label className="text-sm font-semibold">Alternative phone<input type="tel" maxLength={32} value={form.alternatePhone} onChange={e => setForm(old => ({ ...old, alternatePhone: e.target.value }))} className={field} /></label>
          <label className="text-sm font-semibold">Email<input type="email" maxLength={254} value={form.email} onChange={e => setForm(old => ({ ...old, email: e.target.value }))} className={field} /></label>
          <label className="text-sm font-semibold">Preferred communication<select value={form.preferredChannel} onChange={e => setForm(old => ({ ...old, preferredChannel: e.target.value }))} className={field}>{channels.map(c => <option key={c} value={c}>{c.replace("_", " ")}</option>)}</select></label>
        </div>
        <details className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer font-bold">Linked learners ({form.links.length})</summary>
          <label className="mt-2 block text-sm font-semibold">Search learners<input type="search" className={field} value={learnerQuery} onChange={e => setLearnerQuery(e.target.value)} /></label>
          {form.campusId && !selectedLearners.length && <p className="mt-2 text-sm text-slate-600">No matching active learners.</p>}
          <div className="mt-2 divide-y divide-slate-100">
            {selectedLearners.map(l => { const link = form.links.find(item => item.learnerId === l.id); return <div key={l.id} className="py-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(link)} onChange={() => toggleLearner(l.id)} /><span className="min-w-0 break-words">{l.name} · {l.classLabel}</span></label>
              {link && <div className="ml-5 mt-2 grid gap-2 sm:grid-cols-3">
                <label className="text-sm">Relationship<select className={field} value={link.relationship} onChange={e => updateLink(l.id, { relationship: e.target.value })}>{relationships.map(r => <option key={r}>{r}</option>)}</select></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={link.primaryContact} onChange={e => updateLink(l.id, { primaryContact: e.target.checked })} /> Primary contact</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={link.emergencyContact} onChange={e => updateLink(l.id, { emergencyContact: e.target.checked })} /> Emergency contact</label>
              </div>}
            </div>; })}
          </div>
        </details>
        {form.id && <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.active} onChange={e => setForm(old => ({ ...old, active: e.target.checked }))} /> Active parent (uncheck to archive)</label>}
        <div className="flex flex-wrap gap-2"><button disabled={busy || !form.campusId || !form.name.trim()} className={button}>Save parent</button><button type="button" disabled={busy} onClick={() => { setFormOpen(false); setForm(blank()); }} className="min-h-11 px-4 text-sm font-semibold underline">Cancel</button></div>
      </form>}
      <section className="khpos-interface-card space-y-3 p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Search parents<input className={field} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, contact or learner" /></label>
          <label className="text-sm font-semibold">Campus<select className={field} value={campusFilter} onChange={e => setCampusFilter(e.target.value)}><option value="">All my campuses</option>{campuses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        </div>
        <button type="button" onClick={() => setShowArchived(old => !old)} className="min-h-11 text-sm font-bold text-brand-700 underline">{showArchived ? "Show active parents" : "Show archived parents"}</button>
        <p className="text-sm text-slate-600">{visible.length} {showArchived ? "archived" : "active"} parent records</p>
        {<RecordPagination items={visible} label="Parent directory" renderItem={parent => <details key={parent.id} className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer break-words font-semibold">{parent.name} · {parent.links.length} linked learners</summary>
          <div className="mt-3 space-y-2 text-sm">
            <p>{campuses.find(c => c.id === parent.campusId)?.name}</p>
            {parent.canManage && <><p className="break-all">{parent.email || "No email"} · {parent.phone || "No phone"}</p>{parent.alternatePhone && <p>Alternative: {parent.alternatePhone}</p>}</>}
            {parent.links.map(link => <div key={link.learnerId} className="border-t pt-2"><p>{learners.find(l => l.id === link.learnerId)?.name ?? "Inactive learner"} · {link.relationship}{link.primaryContact ? " · Primary" : ""}{link.emergencyContact ? " · Emergency" : ""}</p>{parent.canManage&&parent.active&&parent.email&&learners.some(l=>l.id===link.learnerId)&&<div className="flex flex-wrap gap-2 text-xs"><button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>void attendanceConsent(parent,link.learnerId,null)}>Check absence email</button><button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>void attendanceConsent(parent,link.learnerId,true)}>Confirm & enable</button><button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>void attendanceConsent(parent,link.learnerId,false)}>Disable</button>{consents[parent.id+":"+link.learnerId]!==undefined&&<span className="self-center">{consents[parent.id+":"+link.learnerId]?"Enabled":"Disabled"}</span>}</div>}</div>)}
            {parent.canManage && <button type="button" disabled={busy} className="min-h-11 font-semibold text-brand-700 underline" onClick={() => edit(parent)}>Edit parent</button>}
          </div>
        </details>} />}
      </section>
    </>}
  </main>;
}
