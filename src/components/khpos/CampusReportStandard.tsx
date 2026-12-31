"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useCallback,useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Template={code:string;title:string;owner_code:string;reviewer_code:string;instructions:string;fields:{key:string;label:string;required:boolean}[]};
type Campus={id:string;name:string;adoptions:{code:string;reportTypeId:string|null;status:string|null}[]};
type Institutional={schoolId:string;school:string;release:{code:string;version:number;name:string}|null;installation:{status:string;adoptedAt:string|null}|null;sourceSchool:boolean|null};
type Snapshot={institutionalStandards:Institutional[];standard:{version:number;status:"draft"|"approved"|"withdrawn";updatedAt:string;reference:string};canApprove:boolean;campuses:Campus[];templates:Template[]};
const field="block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950";
const button="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const roles=(code:string)=>code.toLowerCase().split("_").map(w=>w[0].toUpperCase()+w.slice(1)).join(" ");
export function CampusReportStandard({organisationId}:{organisationId?:string}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [selected,setSelected]=useState(""),[start,setStart]=useState(""),[reference,setReference]=useState("");
 const request=useCallback(async(payload?:Record<string,unknown>)=>{
  try{
   const token=(await client?.auth.getSession())?.data.session?.access_token;
   if(!token){setData(null);if(!organisationId)setError("Sign in to view the standard.");return false;}
   const url="/api/khpos/hq/networks/report-standard"+(organisationId?"?organisationId="+encodeURIComponent(organisationId):"");
   const res=await fetch(url,{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
   const result=await res.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!res.ok||!result.ok||!result.snapshot){setError(result.error??"Standard could not load.");if(res.status===403||res.status===401)setData(null);return false;}
   setData(result.snapshot);setError("");return true;
  }catch{setError("Report standard is unreachable. Please retry.");return false;}
 },[client,organisationId]);
 useEffect(()=>{const timer=window.setTimeout(()=>{setBusy(true);void request().finally(()=>setBusy(false));},0);return()=>window.clearTimeout(timer);},[request]);
 async function act(payload:Record<string,unknown>,message:string){
  setBusy(true);setNotice("");
  try{if(await request(payload)){setNotice(message);setReference("");}}finally{setBusy(false);}
 }
 const campus=data?.campuses.find(c=>c.id===selected)??data?.campuses[0];
 if(organisationId&&!campus&&!error)return null;
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6" aria-label="Campus report standard">
  <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">KNS campus replication</p><h2 className="text-xl font-bold">Campus report standard</h2><p className="mt-1 text-sm text-slate-600">Approved exception-review templates, adopted through the existing School Reports engine. No records or staff credentials are copied.</p></div><button type="button" className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold" disabled={busy} onClick={()=>{setBusy(true);void request().finally(()=>setBusy(false));}}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm text-slate-600">Fetching or saving report standard.</p>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {data&&<>
   <div className="space-y-2 border-b pb-4"><h3 className="font-bold">Existing institutional KAEC Standard</h3><p className="text-sm text-slate-600">Policies, processes, tools, checklists and controlled work are inherited through the existing school-level standard installation and adoption workflow. This does not clone staff or learner records or certify local implementation.</p>
   <div className="khpos-network-card-grid">{<RecordPagination items={data.institutionalStandards} renderItem={i=><article key={i.schoolId} className="rounded-xl border p-3"><p className="font-semibold">{i.school}</p><p className="text-sm text-slate-600">{i.release?i.release.name+" · v"+i.release.version:"No active institutional release"}</p><p className="text-sm">{i.installation?.status==="active"?"Adopted":i.installation?.status==="pending_adoption"?"Installed; adoption pending":i.sourceSchool?"Source school; adoption not established":i.release?"Active release not installed":"Awaiting published release"}</p>{organisationId===i.schoolId&&<Link className="text-sm font-bold text-brand-700 underline" href={"/khpos/"+i.schoolId+"/standard"}>Review institutional standard</Link>}</article>} />}</div>
   </div>
   <p className="rounded-xl bg-slate-50 p-3 text-sm font-semibold">Standard v{data.standard.version} · {data.standard.status}{data.standard.reference?" · "+data.standard.reference:""}</p>
   {data.canApprove&&<div className="space-y-2 rounded-xl border border-slate-200 p-3"><label className="block space-y-1 text-sm font-semibold">Approval or withdrawal authority reference<input value={reference} onChange={e=>setReference(e.target.value)} className={field} maxLength={240}/></label><button type="button" className={button} disabled={busy||reference.trim().length<6} onClick={()=>{const action=data.standard.status==="approved"?"withdraw":"approve";if(window.confirm(action==="withdraw"?"Withdraw approval for future adoptions? Existing local schedules will remain.":"Approve this exact version for optional campus adoption?"))void act({action,reference,updatedAt:data.standard.updatedAt},"Standard decision saved.");}}>{data.standard.status==="approved"?"Withdraw future adoption approval":"Approve standard for adoption"}</button><p className="text-xs text-slate-600">Approval requires MFA and does not activate reports at any school.</p></div>}
   {campus&&<div className="space-y-3"><label className="block space-y-1 text-sm font-semibold">Campus<select className={field} value={campus.id} disabled={busy} onChange={e=>{setSelected(e.target.value);setNotice("");}}>{data.campuses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="block space-y-1 text-sm font-semibold">Future weekly schedule start date<input type="date" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label><p className="text-xs text-slate-600">Choose only templates not covered by existing reports. Each adoption creates an active weekly report schedule beginning on the selected date for the matching campus role.</p></div>}
   <div className="khpos-network-card-grid khpos-network-template-grid">{<RecordPagination items={data.templates} renderItem={t=>{const adoption=campus?.adoptions.find(a=>a.code===t.code);return <article key={t.code} className="space-y-2 rounded-xl border border-slate-200 p-3"><h3 className="font-bold">{t.title}</h3><p className="text-xs text-slate-600">Weekly · {roles(t.owner_code)} → {roles(t.reviewer_code)}</p><p className="text-sm">{t.instructions}</p><details className="text-sm"><summary className="cursor-pointer font-semibold">Preview report fields</summary><ul className="mt-2 list-disc space-y-1 pl-5">{t.fields.map(f=><li key={f.key}>{f.label}{f.required?" (required)":""}</li>)}</ul></details>{adoption?<p className="text-sm font-semibold">Previously adopted · {adoption.status??"schedule no longer available"}</p>:campus&&<button type="button" className={button} disabled={busy||data.standard.status!=="approved"||!start} onClick={()=>{if(window.confirm("Create this weekly schedule for "+campus.name+"? Confirm no equivalent report is already required."))void act({action:"adopt",portfolioId:campus.id,templateCode:t.code,startDate:start},"Report schedule adopted. Manage it in School Reports.");}}>Adopt this template</button>}</article>}} />}</div>
   {organisationId&&campus&&<Link className="font-bold text-brand-700 underline" href={"/khpos/"+organisationId+"/reports"}>Manage local schedules in School Reports</Link>}
  </>}
 </section>;
}
