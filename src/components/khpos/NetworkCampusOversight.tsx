"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import {captureAttendanceLocation,LOCATION_LABELS,type AttendanceLocation} from "@/lib/khpos/attendance-location";
type Campus={portfolio_id:string;organisation_id:string;campus_name:string;school_name:string;network_lead:boolean;pathfinder:boolean;school_guardian:boolean};
type VisitEvidence=AttendanceLocation&{exceptionReason?:string};
type RecordRow={id:string;kind:"visit"|"improvement"|"escalation";title:string;expectation:string;due_on:string;priority:string;visit_mode:string|null;status:"open"|"submitted"|"returned"|"verified";response_note:string;evidence_reference:string;review_note:string;updated_at:string;submitted_by:string|null;visit_check_in_at:string|null;visit_check_out_at:string|null;visit_attendee:string|null;visit_check_in_evidence:VisitEvidence|null;visit_check_out_evidence:VisitEvidence|null;visit_reset_reason:string};
type Snapshot={campuses:Campus[];selected:string|null;records:RecordRow[];counts:{open:number;awaitingReview:number;overdue:number};capped:boolean;page:number;pageSize:number;total:number};
const field="block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950";
const button="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const types={visit:"Pathfinder visit",improvement:"Improvement action",escalation:"Guardian escalation"};
const statuses={open:"Open",submitted:"Awaiting review",returned:"Returned",verified:"Verified"};
const initial={kind:"visit",title:"",expectation:"",dueOn:"",priority:"normal",mode:"virtual"};
export function NetworkCampusOversight({organisationId,initialPortfolio}:{organisationId?:string;initialPortfolio?:string}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[viewer,setViewer]=useState("");
 const [draft,setDraft]=useState(initial),[notes,setNotes]=useState<Record<string,string>>({}),[evidence,setEvidence]=useState<Record<string,string>>({});
 const [visitReasons,setVisitReasons]=useState<Record<string,string>>({}),[visitDates,setVisitDates]=useState<Record<string,string>>({});
 const [showForm,setShowForm]=useState(false),[filter,setFilter]=useState("active");
 const request=useCallback(async(portfolio?:string,payload?:Record<string,unknown>,query={filter:"active",page:1,size:20})=>{
  try{
   const session=(await client?.auth.getSession())?.data.session;
   if(!session?.access_token){setSnapshot(null);if(!organisationId)setError("Sign in to view campus supervision.");return false;}
   setViewer(session.user.id);
   const params=new URLSearchParams();
   if(organisationId)params.set("organisationId",organisationId);
   if(portfolio)params.set("portfolioId",portfolio);
   params.set("filter",query.filter);params.set("page",String(query.page));params.set("size",String(query.size));
   const response=await fetch("/api/khpos/hq/networks/campus?"+params.toString(),{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
   const result=await response.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!response.ok||!result.ok||!result.snapshot){setError(result.error??"Campus supervision could not load.");if(response.status===403||response.status===401)setSnapshot(null);return false;}
   setSnapshot(result.snapshot);setError("");return true;
  }catch{setError("Campus supervision is unreachable. Please retry.");return false;}
 },[client,organisationId]);
 useEffect(()=>{const timer=window.setTimeout(()=>{void request(initialPortfolio).finally(()=>setLoading(false));},0);return()=>window.clearTimeout(timer);},[request,initialPortfolio]);
 const paging={filter,page:snapshot?.page??1,size:snapshot?.pageSize??20};
 const campus=snapshot?.campuses.find(c=>c.portfolio_id===snapshot.selected);
 const canPlan=Boolean(campus&&(campus.network_lead||campus.pathfinder)&&!organisationId);
 const canEscalate=Boolean(campus?.school_guardian);
 const kinds=[...(canPlan?["visit","improvement"]:[]),...(canEscalate?["escalation"]:[])];
 const draftKind=kinds.includes(draft.kind)?draft.kind:kinds[0]??"";
 async function act(payload:Record<string,unknown>,message:string){
  if(!campus)return;
  setBusy(true);setError("");setNotice("");
  try{if(await request(campus.portfolio_id,{...payload,portfolioId:campus.portfolio_id},{...paging,page:1})){
    setNotice(message);setNotes({});setEvidence({});if(payload.action==="create"){setDraft(initial);setShowForm(false);}
  }}finally{setBusy(false);}
 }
 async function recordAttendance(r:RecordRow,action:"check_in"|"check_out"){
  if(!campus)return;
  setBusy(true);setError("");setNotice("");
  try{
   let location=await captureAttendanceLocation();
   if(location.status!=="captured"){
    const reason=window.prompt("Location could not be captured. Explain the technical exception for leadership review (at least 5 characters; no personal information). You may cancel and retry.");
    if(!reason||reason.trim().length<5){setError("Location exception not recorded. Retry location capture or provide a reason.");return;}
    location={...location,reason:reason.trim().slice(0,500)};
   }
   if(await request(campus.portfolio_id,{action,id:r.id,updatedAt:r.updated_at,portfolioId:campus.portfolio_id,location},paging)){
    setNotice(action==="check_in"?"Visit check-in recorded.":"Visit check-out recorded. Submit your outcome for review.");
   }
  }finally{setBusy(false);}
 }
 if(loading)return null;
 if(!campus&&!error)return null;
 const records=snapshot?.records??[];
 const changePage=async(next:{filter:string;page:number;size:number})=>{setBusy(true);try{if(await request(snapshot?.selected??undefined,undefined,next))setFilter(next.filter);}finally{setBusy(false);}};
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6" aria-label="KNS campus supervision">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">KNS Network</p><h2 className="text-lg font-bold text-slate-950">Campus supervision & improvement</h2><p className="mt-1 text-sm text-slate-600">Pathfinder visits, improvement actions, Guardian responses and independent review.</p></div><button type="button" disabled={busy} className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold" onClick={()=>{setBusy(true);void request(snapshot?.selected??undefined,undefined,paging).finally(()=>setBusy(false));}}>Refresh</button></div>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {campus&&snapshot&&<>
   <label className="block space-y-1 text-sm font-semibold">Campus<select className={field} value={campus.portfolio_id} disabled={busy} onChange={e=>{setBusy(true);setNotes({});setEvidence({});setNotice("");setShowForm(false);void request(e.target.value,undefined,{...paging,page:1}).finally(()=>setBusy(false));}}>{snapshot.campuses.map(c=><option key={c.portfolio_id} value={c.portfolio_id}>{c.school_name} — {c.campus_name}</option>)}</select></label>
   <div className="khpos-network-kpi-grid">{[["Open actions",snapshot.counts.open],["Awaiting review",snapshot.counts.awaitingReview],["Overdue",snapshot.counts.overdue]].map(([title,value])=><div key={title} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-600">{title}</p><p className="text-lg font-bold">{value}</p></div>)}</div>
   {kinds.length>0&&<button type="button" className={button} disabled={busy} onClick={()=>setShowForm(v=>!v)}>{showForm?"Close form":canPlan?"New supervision record":"Escalate to Network Guardian"}</button>}
   {showForm&&kinds.length>0&&<form className="khpos-network-form rounded-xl border border-slate-200 bg-slate-50 p-3" onSubmit={e=>{e.preventDefault();void act({action:"create",...draft,kind:draftKind},"Supervision record created.");}}>
    <label className="block space-y-1 text-sm font-semibold">Record type<select className={field} value={draftKind} onChange={e=>setDraft(d=>({...d,kind:e.target.value}))}>{kinds.map(k=><option key={k} value={k}>{types[k as keyof typeof types]}</option>)}</select></label>
    <label className="block space-y-1 text-sm font-semibold">Title<input className={field} required minLength={4} maxLength={180} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
    <label className="block space-y-1 text-sm font-semibold">{draftKind==="visit"?"Visit purpose":draftKind==="escalation"?"Issue and support required":"Required improvement"}<textarea className={field} required minLength={10} maxLength={2000} rows={3} value={draft.expectation} onChange={e=>setDraft(d=>({...d,expectation:e.target.value}))}/></label>
    <label className="block space-y-1 text-sm font-semibold">{draftKind==="visit"?"Visit date":"Due date"}<input type="date" className={field} required value={draft.dueOn} onChange={e=>setDraft(d=>({...d,dueOn:e.target.value}))}/></label>
    {draftKind==="visit"&&<label className="block space-y-1 text-sm font-semibold">Visit mode<select className={field} value={draft.mode} onChange={e=>setDraft(d=>({...d,mode:e.target.value}))}><option value="virtual">Virtual</option><option value="onsite">On-site</option></select></label>}
    <label className="block space-y-1 text-sm font-semibold">Priority<select className={field} value={draft.priority} onChange={e=>setDraft(d=>({...d,priority:e.target.value}))}><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option></select></label>
    <button type="submit" className={button} disabled={busy}>Save record</button>
   </form>}
   <label className="block space-y-1 text-sm font-semibold">Show records<select className={field} value={filter} disabled={busy} onChange={e=>void changePage({...paging,filter:e.target.value,page:1})}><option value="active">Needs attention</option><option value="submitted">Awaiting review</option><option value="verified">Verified</option><option value="all">All records</option></select></label>
   <div className="flex flex-wrap items-end justify-between gap-3"><label className="block text-sm font-semibold">Records per page<select className={field} disabled={busy} value={snapshot.pageSize} onChange={e=>void changePage({...paging,size:Number(e.target.value),page:1})}>{[20,50,100].map(n=><option key={n} value={n}>{n}</option>)}</select></label><p className="text-sm text-slate-600">{snapshot.total} matching records · Page {snapshot.page} of {Math.max(1,Math.ceil(snapshot.total/snapshot.pageSize))}</p></div>
   {!records.length&&<p className="text-sm text-slate-600">No matching supervision records.</p>}
   <div className="khpos-network-card-grid">{records.map(r=>{
    const onsite=r.kind==="visit"&&r.visit_mode==="onsite";
    const attendanceComplete=!!r.visit_check_out_at&&r.visit_attendee===viewer;
    const submit=(r.status==="open"||r.status==="returned")&&(r.kind==="improvement"?campus.school_guardian:canPlan)&&(!onsite||(campus.pathfinder&&attendanceComplete));
    const canAttend=onsite&&campus.pathfinder&&!organisationId&&r.status==="open";
    const canReset=onsite&&campus.network_lead&&!organisationId&&(r.status==="open"||r.status==="returned");
    const review=r.status==="submitted"&&canPlan&&campus.network_lead&&!campus.school_guardian&&r.submitted_by!==viewer;
    return <article key={r.id} className="space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
     <div className="flex flex-wrap justify-between gap-2"><div className="min-w-0"><p className="text-xs font-semibold text-brand-700">{types[r.kind]}</p><h3 className="break-words font-bold">{r.title}</h3></div><span className="text-xs font-bold text-slate-600">{statuses[r.status]} · {r.priority}</span></div>
     <p className="break-words text-sm text-slate-700">{r.expectation}</p><p className="text-xs text-slate-600">Due: {r.due_on}{r.visit_mode?" · "+r.visit_mode:""}</p>
     {onsite&&<div className="space-y-2 rounded-xl bg-slate-50 p-3">
      <p className="text-sm font-semibold">Visit attendance</p>
      <p className="text-xs text-slate-600">Check-in: {r.visit_check_in_at?new Date(r.visit_check_in_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):"Not recorded"}{r.visit_check_in_evidence?" · "+(LOCATION_LABELS[r.visit_check_in_evidence.status]??r.visit_check_in_evidence.status):""}</p>
      <p className="text-xs text-slate-600">Check-out: {r.visit_check_out_at?new Date(r.visit_check_out_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):"Not recorded"}{r.visit_check_out_evidence?" · "+(LOCATION_LABELS[r.visit_check_out_evidence.status]??r.visit_check_out_evidence.status):""}</p>
      {r.visit_check_in_evidence?.exceptionReason&&<p className="text-xs break-words">Check-in exception: {r.visit_check_in_evidence.exceptionReason}</p>}
      {r.visit_check_out_evidence?.exceptionReason&&<p className="text-xs break-words">Check-out exception: {r.visit_check_out_evidence.exceptionReason}</p>}
      {r.visit_reset_reason&&<p className="text-xs break-words">Rescheduling reason: {r.visit_reset_reason}</p>}
      {canAttend&&!r.visit_check_in_at&&<button type="button" className={button} disabled={busy} onClick={()=>void recordAttendance(r,"check_in")}>Check in with location</button>}
      {canAttend&&r.visit_check_in_at&&!r.visit_check_out_at&&r.visit_attendee===viewer&&<button type="button" className={button} disabled={busy} onClick={()=>void recordAttendance(r,"check_out")}>Check out with location</button>}
      {canAttend&&r.visit_check_in_at&&r.visit_attendee!==viewer&&<p className="text-xs text-slate-600">Another Pathfinder recorded attendance. Network leadership must reschedule before you can check in.</p>}
      {canReset&&<details><summary className="cursor-pointer text-sm font-semibold">Reschedule or reset attendance</summary><div className="mt-2 space-y-2"><label className="block text-sm font-semibold">New visit date<input type="date" className={field} value={visitDates[r.id]??r.due_on} onChange={e=>setVisitDates(old=>({...old,[r.id]:e.target.value}))}/></label><label className="block text-sm font-semibold">Reason<textarea className={field} rows={2} maxLength={1000} value={visitReasons[r.id]??""} onChange={e=>setVisitReasons(old=>({...old,[r.id]:e.target.value}))}/></label><button type="button" className={button} disabled={busy||(visitReasons[r.id]??"").trim().length<15} onClick={()=>{if(window.confirm("Reset attendance and reopen this visit? Prior evidence remains in the audit history."))void act({action:"reset_visit",id:r.id,updatedAt:r.updated_at,note:visitReasons[r.id],dueOn:visitDates[r.id]??r.due_on},"Visit rescheduled.");}}>Save rescheduled visit</button></div></details>}
      <p className="text-xs text-slate-600">Location is requested only on check-in or check-out. Boundary evidence is subject to independent review and is not proof of physical presence.</p>
     </div>}
     {r.response_note&&<p className="break-words text-sm"><strong>Outcome:</strong> {r.response_note}</p>}
     {r.evidence_reference&&<p className="break-words text-sm"><strong>Evidence reference:</strong> {r.evidence_reference}</p>}
     {r.review_note&&<p className="break-words text-sm"><strong>Review:</strong> {r.review_note}</p>}
     {(submit||review)&&<div className="space-y-2 rounded-xl bg-slate-50 p-3">
      <label className="block space-y-1 text-sm font-semibold">{review?"Independent review":"Outcome or corrective action"}<textarea className={field} rows={3} maxLength={review?1500:2000} value={notes[r.id]??""} onChange={e=>setNotes(old=>({...old,[r.id]:e.target.value}))}/></label>
      {submit&&<label className="block space-y-1 text-sm font-semibold">Evidence reference<input className={field} maxLength={500} value={evidence[r.id]??""} onChange={e=>setEvidence(old=>({...old,[r.id]:e.target.value}))}/></label>}
      {submit&&<button type="button" className={button} disabled={busy||(notes[r.id]??"").trim().length<10||(evidence[r.id]??"").trim().length<4} onClick={()=>void act({action:"submit",id:r.id,updatedAt:r.updated_at,note:notes[r.id],evidence:evidence[r.id]},"Evidence submitted for independent review.")}>Submit evidence</button>}
      {review&&<div className="flex flex-wrap gap-2">{(["verify","return"] as const).map(action=><button type="button" key={action} className={button} disabled={busy||(notes[r.id]??"").trim().length<10} onClick={()=>void act({action,id:r.id,updatedAt:r.updated_at,note:notes[r.id]},action==="verify"?"Evidence verified.":"Returned for further work.")}>{action==="verify"?"Verify evidence":"Return for correction"}</button>)}</div>}
     </div>}
    </article>;
   })}</div>
   <div className="flex justify-between gap-2"><button type="button" className={button} disabled={busy||snapshot.page<=1} onClick={()=>void changePage({...paging,page:snapshot.page-1})}>Previous</button><button type="button" className={button} disabled={busy||snapshot.page*snapshot.pageSize>=snapshot.total} onClick={()=>void changePage({...paging,page:snapshot.page+1})}>Next</button></div>
   <p className="text-xs leading-relaxed text-slate-600">Do not include names or sensitive details of learners. Urgent safeguarding matters must follow the school's immediate safeguarding procedures; this register is not an emergency notification system. On-site visits require attendance evidence; the location result is a device-reported signal, not proof of physical presence.</p>
  </>}
 </section>;
}
