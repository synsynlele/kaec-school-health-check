"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Commitment={id:string;title:string;agreed_expectation:string;evidence_expected:string;status:string;priority:string;due_on:string|null;progress_note:string;evidence_reference:string;updated_at:string};
type Visit={id:string;title:string;mode:string;status:string;scheduled_start_at:string;outcome_note:string;issues_note:string;resolution_note:string;evidence_reference:string;next_action:string;updated_at:string;reviewed_at:string|null;review_note:string};
type Snapshot={schools:{id:string;name:string;pathfinder:string|null}[];selected:string|null;commitments:Commitment[];visits:Visit[];capped:boolean};
const field="block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950";
const button="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
export function NetworkPartnerOversight({initialEngagement}:{initialEngagement?:string}={}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[notes,setNotes]=useState<Record<string,string>>({});
 const request=useCallback(async(engagement?:string,payload?:Record<string,unknown>)=>{
  try{
   const token=(await client?.auth.getSession())?.data.session?.access_token;
   if(!token){setError("Sign in to view partner oversight.");setSnapshot(null);return false;}
   const query=engagement?"?engagementId="+encodeURIComponent(engagement):"";
   const res=await fetch("/api/khpos/hq/networks/partners"+query,{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
   const result=await res.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!res.ok||!result.ok||!result.snapshot){setError(result.error??"Partner oversight could not load.");if(res.status===401||res.status===403)setSnapshot(null);return false;}
   setSnapshot(result.snapshot);setError("");return true;
  }catch{setError("Partner oversight is unreachable. Please retry.");return false;}
 },[client]);
 useEffect(()=>{const timer=window.setTimeout(()=>{setBusy(true);void request(initialEngagement).finally(()=>setBusy(false));},0);return()=>window.clearTimeout(timer);},[request,initialEngagement]);
 async function review(action:string,row:{id:string;updated_at:string}){
  if(!snapshot?.selected)return;
  setBusy(true);setNotice("");
  try{if(await request(snapshot.selected,{action,id:row.id,updatedAt:row.updated_at,note:notes[row.id]})){
   setNotice("Independent review recorded.");setNotes(old=>({...old,[row.id]:""}));
  }}finally{setBusy(false);}
 }
 const reason=(id:string)=><label className="block space-y-1 text-sm font-semibold">Independent review reason<textarea rows={3} maxLength={1500} className={field} value={notes[id]??""} onChange={e=>setNotes(old=>({...old,[id]:e.target.value}))}/></label>;
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6">
  <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">Independent partner network</p><h2 className="text-lg font-bold">Lead Pathfinder review desk</h2><p className="mt-1 text-sm text-slate-600">Review existing school commitments and visit records. This does not alter partnership agreements.</p></div><button className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold" disabled={busy} onClick={()=>{setBusy(true);void request(snapshot?.selected??undefined).finally(()=>setBusy(false));}}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm text-slate-600">Fetching or saving partner records.</p>}
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {snapshot&&!snapshot.schools.length&&<p className="text-sm text-slate-600">No active, verified partner agreements.</p>}
  {snapshot&&snapshot.selected&&<>
   <label className="block space-y-1 text-sm font-semibold">Partner school<select className={field} value={snapshot.selected} disabled={busy} onChange={e=>{setBusy(true);setNotice("");setNotes({});void request(e.target.value).finally(()=>setBusy(false));}}>{snapshot.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <p className="text-sm text-slate-600">Assigned Pathfinder: {snapshot.schools.find(s=>s.id===snapshot.selected)?.pathfinder??"Not available"}</p>
   {snapshot.capped&&<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Only the latest 100 commitments and 100 visits are shown.</p>}
   <h3 className="font-bold">Blocked work & evidence awaiting review</h3>
   {!snapshot.commitments.length&&<p className="text-sm text-slate-600">No blocked or submitted commitments.</p>}
   <div className="khpos-network-card-grid">{<RecordPagination items={snapshot.commitments} renderItem={r=><article key={r.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
    <div className="flex flex-wrap justify-between gap-2"><h4 className="break-words font-bold">{r.title}</h4><span className="text-xs font-semibold">{r.status==="blocked"?"Blocked":"Awaiting review"} · {r.priority}</span></div>
    <p className="text-sm break-words">{r.agreed_expectation}</p><p className="text-xs text-slate-600">Due: {r.due_on??"Not set"}</p>
    <p className="text-sm break-words"><strong>Evidence expected:</strong> {r.evidence_expected}</p>
    {r.progress_note&&<p className="text-sm break-words"><strong>Progress:</strong> {r.progress_note}</p>}
    {r.evidence_reference&&<p className="text-sm break-words"><strong>Evidence reference:</strong> {r.evidence_reference}</p>}
    {r.status==="evidence_submitted"&&<div className="space-y-2">{reason(r.id)}<div className="flex flex-wrap gap-2">{(["verify","return"] as const).map(a=><button type="button" key={a} className={button} disabled={busy||(notes[r.id]??"").trim().length<15} onClick={()=>void review(a,r)}>{a==="verify"?"Verify":"Return for correction"}</button>)}</div></div>}
   </article>} />}</div>
   <h3 className="font-bold">Pathfinder visits and outcomes</h3>
   {!snapshot.visits.length&&<p className="text-sm text-slate-600">No scheduled or completed visits.</p>}
   <div className="khpos-network-card-grid">{<RecordPagination items={snapshot.visits} renderItem={r=><article key={r.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
    <div className="flex flex-wrap justify-between gap-2"><h4 className="break-words font-bold">{r.title}</h4><span className="text-xs font-semibold">{r.reviewed_at?"Reviewed":r.status.replaceAll("_"," ")} · {r.mode}</span></div>
    <p className="text-xs text-slate-600">{new Date(r.scheduled_start_at).toLocaleString()}</p>
    {[["Outcome",r.outcome_note],["Issues",r.issues_note],["Resolution",r.resolution_note],["Evidence",r.evidence_reference],["Next action",r.next_action],["Review",r.review_note]].filter(([,value])=>value).map(([label,value])=><p key={label} className="text-sm break-words"><strong>{label}:</strong> {value}</p>)}
    {r.status==="completed"&&!r.reviewed_at&&<div className="space-y-2">{reason(r.id)}<button type="button" className={button} disabled={busy||(notes[r.id]??"").trim().length<15} onClick={()=>void review("review_visit",r)}>Record independent visit review</button></div>}
   </article>} />}</div>
  </>}
 </section>;
}
