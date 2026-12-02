"use client";
import {useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import type {KhposOpsPolicy,KhposOpsPolicyVersion} from "@/lib/khpos/ops/library";
type Staff={id:string;name:string;roles:string[];acknowledgedAt:string|null};
type Archived={id:string;name:string;code:string;reason:string;retiredAt:string;versions:KhposOpsPolicyVersion[]};
const sections=[["Principles","principles"],["Policy statements","policyStatements"],["Roles and responsibilities","rolesResponsibilities"],["Rules","rules"],["Exceptions","exceptions"],["Escalation","escalation"],["Records and evidence","recordsEvidence"]] as const;
async function policyRequest(school:string,query="",body?:object){
 const client=createBrowserSupabaseClient(),token=(await client?.auth.getSession())?.data.session?.access_token;
 if(!token)throw new Error("Sign in again.");
 const response=await fetch(`/api/khpos/ops/policy-maintenance/${school}${query}`,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});
 const data=await response.json();
 if(!response.ok)throw new Error(data?.error??"Policy information unavailable.");
 return data.result;
}
export function PolicyMaintenance({organisationId,policy,canArchive,onArchived}:{organisationId:string;policy:KhposOpsPolicy;canArchive:boolean;onArchived:()=>void}){
 const [staff,setStaff]=useState<Staff[]|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[reason,setReason]=useState(""),[filter,setFilter]=useState("all"),[limit,setLimit]=useState(20);
 const custom=policy.code.includes("-CUSTOM-")&&policy.priority!=="C0";
 async function load(){
  setBusy(true);setMessage("");
  try{setStaff(await policyRequest(organisationId,"?action=staff&policy="+encodeURIComponent(policy.id)));}catch(e){setMessage(e instanceof Error?e.message:"Could not load staff.");}finally{setBusy(false);}
 }
 async function retire(){
  if(!canArchive||!custom||reason.trim().length<10||busy||!window.confirm("Archive this custom policy? It will stop being available to staff and families. Historical records will be kept."))return;
  setBusy(true);setMessage("");
  try{await policyRequest(organisationId,"",{policyId:policy.id,reason});onArchived();}catch(e){setMessage(e instanceof Error?e.message:"Policy could not be archived.");}finally{setBusy(false);}
 }
 const matched=staff?.filter(s=>filter==="all"||(filter==="pending"?!s.acknowledgedAt:Boolean(s.acknowledgedAt)))??[];
 const acknowledged=staff?.filter(s=>s.acknowledgedAt).length??0;
 return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
  {policy.activeVersion&&<div className="space-y-3">
   <h4 className="font-black">Staff acknowledgement tracking</h4>
   <p className="text-sm text-slate-600">Counts distinct active school accounts assigned to mandatory roles. Pending positions and family accounts are tracked separately.</p>
   <button type="button" onClick={()=>void load()} disabled={busy} className="min-h-11 rounded-xl border px-4 text-sm font-bold">{staff?"Refresh staff list":"View staff acknowledgements"}</button>
   {staff&&<><div className="grid gap-2 sm:grid-cols-3">{[["Required",staff.length],["Acknowledged",acknowledged],["Outstanding",staff.length-acknowledged]].map(([label,count])=><div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-bold text-slate-600">{label}</p><p className="text-xl font-black">{count}</p></div>)}</div>
    <label className="block text-sm font-bold">Filter <select value={filter} onChange={e=>{setFilter(e.target.value);setLimit(20);}} className="ml-2 rounded-lg border bg-white p-2"><option value="all">All required staff</option><option value="pending">Outstanding</option><option value="complete">Acknowledged</option></select></label>
    <div className="space-y-2">{matched.slice(0,limit).map(s=><div key={s.id} className="flex flex-wrap justify-between gap-2 rounded-xl border p-3 text-sm"><div className="min-w-0 break-words"><b>{s.name}</b><p className="text-xs text-slate-600">{s.roles.join(", ")}</p></div><span className={s.acknowledgedAt?"text-emerald-800":"text-amber-800"}>{s.acknowledgedAt?new Date(s.acknowledgedAt).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"}):"Outstanding"}</span></div>)}</div>
    {!matched.length&&<p className="text-sm text-slate-600">No matching required staff accounts.</p>}
    {matched.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+20)} className="min-h-11 rounded-xl border px-4 text-sm font-bold">Show 20 more</button>}
   </>}
  </div>}
  {canArchive&&custom&&<details className="rounded-xl border border-amber-200 p-3"><summary className="cursor-pointer text-sm font-bold text-amber-900">Archive independent custom policy</summary>
   <p className="mt-2 text-sm text-slate-600">Protected standards, critical controls, linked policies and policies with open revisions cannot be archived here.</p>
   <label className="mt-2 block text-sm font-bold">Reason for withdrawal<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000} className="mt-2 w-full rounded-xl border p-3 text-sm" rows={3}/></label>
   <button type="button" disabled={busy||reason.trim().length<10} onClick={()=>void retire()} className="min-h-11 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white disabled:opacity-50">Archive policy</button>
  </details>}
  {message&&<p role="status" className="text-sm font-semibold">{message}</p>}
 </section>;
}
export function PolicyArchives({organisationId}:{organisationId:string}){
 const [items,setItems]=useState<Archived[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){setBusy(true);setError("");try{setItems(await policyRequest(organisationId));}catch(e){setError(e instanceof Error?e.message:"Archive unavailable.");}finally{setBusy(false);}}
 return <details className="rounded-2xl border border-slate-200 bg-white p-4">
  <summary className="cursor-pointer font-black">Policy archive</summary>
  <p className="mt-2 text-sm text-slate-600">Withdrawn custom policies and their preserved historical versions.</p>
  <button type="button" disabled={busy} onClick={()=>void load()} className="mt-3 min-h-11 rounded-xl border px-4 text-sm font-bold">{items?"Refresh archive":"Load archived policies"}</button>
  {error&&<p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
  {items?.length===0&&<p className="mt-3 text-sm">No archived policies.</p>}
  {items?.map(item=><details key={item.id} className="mt-3 rounded-xl border p-3 text-sm"><summary className="cursor-pointer font-bold">{item.name} · Archived</summary><p className="mt-2 break-words">{item.reason}</p><p className="text-xs text-slate-600">{new Date(item.retiredAt).toLocaleDateString("en-NG",{timeZone:"Africa/Lagos"})}</p>
   {item.versions.map(v=><details key={v.id} className="mt-2 rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Version {v.version} · {v.status}</summary><div className="mt-3 space-y-2 break-words"><p><b>Purpose:</b> {v.purpose}</p><p><b>Scope:</b> {v.scope}</p>{sections.map(([label,key])=><div key={key}><b>{label}</b><ul className="list-disc pl-5">{v[key].map((line,i)=><li key={i}>{line}</li>)}</ul></div>)}</div></details>)}
  </details>)}
 </details>;
}
