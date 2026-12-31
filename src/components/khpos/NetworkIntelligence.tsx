"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Campus={id:string;name:string;school?:string;pathfinder:string|null;open:number;overdue:number;critical:number;awaitingReview:number;escalations?:number;blocked?:number;unreviewedVisits?:number;pastDueVisits?:number;lastActivity:string|null};
type Launch={id:string;name:string;status:string;targetDate:string;verified:number;total:number;overdue:number;awaitingReview:number;effectiveReady:boolean};
type Snapshot={kns:Campus[];partners:Campus[];launches:Launch[];asOf:string};
export type NetworkAttentionTarget={kind:"kns"|"partners"|"launch";id:string};
export function NetworkIntelligence({onOpen}:{onOpen:(target:NetworkAttentionTarget)=>void}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[exceptions,setExceptions]=useState(true);
 const inFlight=useRef(false);
 const load=useCallback(async()=>{
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setError("");
  try{
   const token=(await client?.auth.getSession())?.data.session?.access_token;
   if(!token){setData(null);setError("Sign in to see your network.");return;}
   const res=await fetch("/api/khpos/hq/networks/intelligence",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const result=await res.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!res.ok||!result.ok||!result.snapshot){if(res.status===401||res.status===403)setData(null);setError(result.error??"Network intelligence could not load.");return;}
   setData(result.snapshot);
  }catch{setError("Network intelligence is unreachable. Please retry.");}finally{inFlight.current=false;setBusy(false);}
 },[client]);
 useEffect(()=>{
  const refresh=()=>{if(document.visibilityState==="visible")void load();};
  const first=window.setTimeout(()=>void load(),0);
  const timer=window.setInterval(refresh,60000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{window.clearTimeout(first);window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
 },[load]);
 const attention=(c:Campus)=>Boolean(c.open||c.overdue||c.critical||c.awaitingReview||!c.pathfinder||c.escalations||c.blocked||c.unreviewedVisits||c.pastDueVisits);
 const render=(title:string,rows:Campus[])=>rows.length>0&&<div className="space-y-2"><h3 className="font-bold">{title}</h3>{rows.filter(c=>!exceptions||attention(c)).length===0&&<p className="text-sm text-slate-600">No current exceptions in this portfolio.</p>}<div className="khpos-network-card-grid">{<RecordPagination items={rows.filter(c=>!exceptions||attention(c))} renderItem={c=><article key={c.id} className="rounded-xl border border-slate-200 p-3">
 <div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-bold">{c.name}</h4>{c.school&&<p className="text-xs text-slate-600">{c.school}</p>}</div><span className="text-xs font-semibold">{c.pathfinder??"No active Pathfinder"}</span></div>
 <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">{[["Open",c.open],["Overdue",c.overdue],["Critical",c.critical],["Awaiting review",c.awaitingReview],["Escalations",c.escalations],["Blocked",c.blocked],["Unreviewed visits",c.unreviewedVisits],["Past-due visits",c.pastDueVisits]].filter(([,n])=>n!==undefined).map(([label,n])=><span key={label} className="rounded-lg bg-slate-100 px-2 py-1">{label}: {n}</span>)}</div>
 <p className="mt-2 text-xs text-slate-600">{c.lastActivity?"Last recorded activity: "+new Date(c.lastActivity).toLocaleString():"No supervision activity recorded."}</p>
 </article>} />}</div></div>;
 const all=data?[...data.kns,...data.partners]:[];
 const queue=data?[
  ...data.kns.map(c=>({kind:"kns" as const,id:c.id,name:c.name,critical:c.critical,overdue:c.overdue,issues:[c.critical?c.critical+" critical action(s)":null,c.escalations?c.escalations+" Guardian escalation(s)":null,c.overdue?c.overdue+" overdue action(s)":null,c.awaitingReview?c.awaitingReview+" awaiting review":null,!c.pathfinder?"No assigned Pathfinder":null].filter(Boolean)})),
  ...data.partners.map(c=>({kind:"partners" as const,id:c.id,name:c.name,critical:c.critical,overdue:c.overdue+(c.pastDueVisits??0),issues:[c.critical?c.critical+" critical commitment(s)":null,c.overdue?c.overdue+" overdue action(s)":null,c.blocked?c.blocked+" blocked commitment(s)":null,c.awaitingReview?c.awaitingReview+" awaiting review":null,c.unreviewedVisits?c.unreviewedVisits+" unreviewed visit(s)":null,c.pastDueVisits?c.pastDueVisits+" overdue visit(s)":null,!c.pathfinder?"No assigned Pathfinder":null].filter(Boolean)})),
  ...data.launches.map(l=>({kind:"launch" as const,id:l.id,name:l.name,critical:l.status==="certified"&&!l.effectiveReady?1:0,overdue:l.overdue,issues:[l.status==="certified"&&!l.effectiveReady?"Certification no longer has an active linked campus":null,l.status==="paused"?"Launch paused":null,l.overdue?l.overdue+" overdue readiness gate(s)":null,l.awaitingReview?l.awaitingReview+" gate(s) awaiting review":null].filter(Boolean)}))
 ].filter(x=>x.issues.length>0).sort((a,b)=>b.critical-a.critical||b.overdue-a.overdue||a.name.localeCompare(b.name)):[];
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6" id="network-intelligence">
  <div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">Leadership attention</p><h2 className="text-xl font-bold">Network Intelligence</h2><p className="mt-1 text-sm text-slate-600">Live supervision exceptions and launch readiness in your authorised portfolio.</p></div><button type="button" disabled={busy} onClick={()=>void load()} className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold">Refresh</button></div>
  {busy&&<p role="status" className="text-sm text-slate-600">Fetching network intelligence.</p>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {data&&<>
   <div className="khpos-network-kpi-grid">{[["Assigned schools",all.length],["Critical open",all.reduce((n,c)=>n+c.critical,0)],["Overdue actions",all.reduce((n,c)=>n+c.overdue,0)],["Awaiting review",all.reduce((n,c)=>n+c.awaitingReview,0)]].map(([label,value])=><div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="text-xl font-bold">{value}</p></div>)}</div>
   <section className="space-y-2 rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Leadership attention queue ({queue.length})</h3><span className="text-xs text-slate-600">Refreshes every minute while open</span></div>
   {!queue.length&&<p className="text-sm text-slate-600">No recorded exceptions currently require attention.</p>}
   <div className="khpos-network-card-grid">{queue.slice(0,20).map(item=><article key={item.kind+":"+item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div className="min-w-0"><p className="font-semibold break-words">{item.name}{item.critical>0&&<span className="ml-2 text-xs font-bold text-red-700">Critical</span>}</p><p className="text-xs text-slate-600">{item.issues.join(" · ")}</p></div><button type="button" className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-bold" onClick={()=>onOpen({kind:item.kind,id:item.id})}>Open workspace</button></article>)}</div>
   {queue.length>20&&<p className="text-xs text-slate-600">Showing the first 20 priorities. Full portfolio summaries are below.</p>}
   <p className="text-xs text-slate-600">These are in-app reminders, not background push notifications or emergency alerts.</p></section>
   <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={exceptions} onChange={e=>setExceptions(e.target.checked)}/>Show only schools requiring attention</label>
   {!all.length&&<p className="text-sm text-slate-600">No active supervised schools in your portfolio.</p>}
   {render("KNS campuses",data.kns)}{render("Independent partner schools",data.partners)}
   {data.launches.length>0&&<div className="space-y-2"><h3 className="font-bold">Campus launch pipeline</h3><div className="khpos-network-card-grid">{<RecordPagination items={data.launches} renderItem={l=><article key={l.id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap justify-between gap-2"><h4 className="font-bold">{l.name}</h4><span className="text-xs font-semibold">{l.effectiveReady?"Certified readiness":l.status==="certified"?"Certification requires active campus":l.status}</span></div><p className="text-sm text-slate-600">Target: {l.targetDate} · {l.verified}/{l.total} verified · {l.overdue} overdue · {l.awaitingReview} awaiting review</p><progress value={l.verified} max={l.total||12} className="mt-2 h-2 w-full accent-emerald-700" aria-label={l.name+" readiness"}/></article>} />}</div></div>}
   <p className="text-xs text-slate-600">Updated {new Date(data.asOf).toLocaleString()}. Counts reflect recorded supervision, not academic quality or financial health. A zero count does not prove that a school has no problems.</p>
  </>}
 </section>;
}
