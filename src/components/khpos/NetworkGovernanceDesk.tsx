"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import Link from "next/link";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";
import { NetworkCampusOversight } from "./NetworkCampusOversight";
import { NetworkPartnerOversight } from "./NetworkPartnerOversight";
import { CampusLaunchCentre } from "./CampusLaunchCentre";
import { NetworkIntelligence,type NetworkAttentionTarget } from "./NetworkIntelligence";
import { CampusReportStandard } from "./CampusReportStandard";
import { NetworkOperationalIndicators } from "./NetworkOperationalIndicators";
import { useCallback,useEffect,useMemo,useState } from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";

type Person={id:string;name:string;role:string};
type Lead={network:"kns"|"partners";leaderId:string|null;leaderName:string|null;reference:string};
type Campus={id:string;name:string;school:string};
type Portfolio={id:string;school:string;campus?:string;active?:boolean;pathfinderId:string|null;pathfinderName:string|null;updatedAt:string;open?:number;blocked?:number;awaitingReview?:number};
type Snapshot={viewer?:{role:string};vision:boolean;knsLead:boolean;partnerLead:boolean;leads:Lead[];kns:Portfolio[];partners:Portfolio[];people:Person[];campuses:Campus[]};
const field="block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900";
const button="min-h-11 min-w-0 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
const panel="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const networkName=(network:string)=>network==="kns"?"KNS Network Guardian":"Lead Pathfinder";

export function NetworkGovernanceDesk(){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [network,setNetwork]=useState<"kns"|"partners">("kns"),[leader,setLeader]=useState(""),[reference,setReference]=useState("");
 const [campus,setCampus]=useState(""),[campusRef,setCampusRef]=useState("");
 const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [view,setView]=useState("overview"),[target,setTarget]=useState<NetworkAttentionTarget|null>(null);
 const request=useCallback(async(payload?:Record<string,unknown>)=>{
  if(!client){setError("Sign-in is unavailable.");return false;}
  try{
   const {data}=await client.auth.getSession();
   if(!data.session?.access_token){setError("Sign in with your authorised Headquarters account.");return false;}
   const result=await fetch("/api/khpos/hq/networks",{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+data.session.access_token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
   const body=await result.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!result.ok||!body.ok||!body.snapshot){setError(body.error??"Network register could not load.");if(result.status===401||result.status===403)setSnapshot(null);return false;}
   setSnapshot(body.snapshot);setDrafts({});setError("");return true;
  }catch{setError("Network register is unreachable. Please retry.");return false;}
 },[client]);
 useEffect(()=>{const timer=window.setTimeout(()=>{void request().finally(()=>setLoading(false));},0);return()=>window.clearTimeout(timer);},[request]);
 async function act(payload:Record<string,unknown>,message:string){
  setBusy(true);setNotice("");setError("");
  try{if(await request(payload))setNotice(message);}finally{setBusy(false);}
 }
 const pathfinders=snapshot?.people??[];
 function portfolio(rows:Portfolio[],kind:"kns"|"partners",manage:boolean){
  return rows.length===0?<p className="text-sm text-slate-500">No authorised schools in this portfolio yet.</p>:<div className="khpos-network-card-grid">{<RecordPagination preserveDrafts items={rows} renderItem={row=>
   <article key={row.id} className="rounded-xl border border-slate-200 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">{row.campus??row.school}</h3>{row.campus&&<p className="text-xs text-slate-500">{row.school}</p>}</div><span className="text-xs font-semibold text-slate-600">{row.active===false?"Inactive":row.pathfinderName??"Unassigned"}</span></div>
    {kind==="partners"&&<p className="mt-2 text-sm text-slate-600">{row.open} open · {row.blocked} blocked · {row.awaitingReview} awaiting review</p>}
    {manage&&row.active!==false&&<div className="mt-3 grid gap-2 grid-cols-1">
     <label className="block space-y-1 text-sm font-semibold">Assigned Pathfinder<select className={field} value={drafts[row.id]??row.pathfinderId??""} onChange={e=>setDrafts(old=>({...old,[row.id]:e.target.value}))} disabled={busy}>
      <option value="">{kind==="kns"?"Unassigned":"Choose a School Pathfinder"}</option>{pathfinders.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select></label>
     <button className={button} disabled={busy||drafts[row.id]===undefined||(kind==="partners"&&!drafts[row.id])} onClick={()=>void act({action:kind==="kns"?"assign_kns":"assign_partner",id:row.id,personId:drafts[row.id],updatedAt:row.updatedAt},"Pathfinder assignment updated.")}>Save assignment</button>
    </div>}
    {snapshot?.vision&&kind==="kns"&&row.active!==false&&<button type="button" disabled={busy} className="mt-3 text-sm font-semibold text-red-700 underline disabled:opacity-50" onClick={()=>{if(window.confirm("Remove this campus from active KNS supervision? Historical records remain."))void act({action:"deactivate_campus",id:row.id,updatedAt:row.updatedAt},"Campus supervision deactivated.");}}>Deactivate supervision</button>}
   </article>} />}</div>;
 }
 return <main className="khpos-network-workspace mx-auto w-full min-w-0 space-y-5 px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8 2xl:px-10">
  <header className="rounded-2xl bg-emerald-950 p-4 text-white sm:p-6 lg:p-8">
   <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">KAEC-NG Headquarters</p>
   <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Network Governance</h1>
   <p className="mt-2 text-sm text-emerald-100">One Headquarters. Separate school networks and accountable Pathfinder portfolios.</p>
   <nav className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold"><Link href="/khpos/hq">Headquarters</Link><Link href="/khpos/hq/schools">School Pathfinders</Link><Link href="/khpos/hq/playbooks">Leadership playbooks</Link><button disabled={busy||loading} onClick={()=>{setLoading(true);void request().finally(()=>setLoading(false));}}>Refresh</button></nav>
  </header>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {loading&&<LoadingScreen />}
  {snapshot&&<nav aria-label="Network workspace" className="khpos-network-tabs rounded-xl border border-slate-200 bg-white p-2 sm:p-3">{[{key:"overview",label:"Overview",allowed:true},{key:"appointments",label:"Appointments & portfolios",allowed:true},{key:"supervision",label:"School supervision",allowed:snapshot.knsLead||snapshot.kns.length>0||snapshot.partnerLead},{key:"launch",label:"Campus launch",allowed:snapshot.knsLead||Boolean(snapshot.viewer?.role)},{key:"standard",label:"Campus standards",allowed:snapshot.knsLead},{key:"operations",label:"Operating indicators",allowed:snapshot.knsLead}].filter(t=>t.allowed).map(t=><button type="button" key={t.key} aria-pressed={view===t.key} className={"min-h-11 min-w-0 rounded-lg border px-2 py-2 text-center text-sm font-bold sm:px-3 "+(view===t.key?"bg-emerald-800 text-white border-emerald-800":"bg-white text-slate-800 border-slate-300")} onClick={()=>{setTarget(null);setView(t.key);}}>{t.label}</button>)}</nav>}
  {snapshot&&view==="overview"&&(snapshot.vision||snapshot.knsLead)&&<section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">KNS Network Guardian</h2><p className="mt-1 text-sm text-slate-600">{snapshot.leads.find(l=>l.network==="kns")?.leaderName??"Appointment vacant"} · {snapshot.kns.filter(p=>p.active!==false).length} registered campus(es)</p></div><div className="flex flex-wrap gap-2"><Link className={button} href="/khpos/hq/playbooks">Role playbooks</Link>{snapshot.vision&&<button type="button" className={button} onClick={()=>setView("appointments")}>Appoint or register campuses</button>}</div></div></section>}
  {snapshot&&view==="overview"&&<NetworkIntelligence onOpen={item=>{if(item.kind==="partners"&&!snapshot.partnerLead){window.location.assign("/khpos/hq/schools");return;}setTarget(item);setView(item.kind==="launch"?"launch":"supervision");}}/>}
  {snapshot&&view==="appointments"&&<>
   {snapshot.vision&&<section className={panel}><h2 className="text-lg font-bold">Network leadership appointments</h2><p className="mt-1 text-sm text-slate-600">Appoint an existing active HQ member to the scoped network role. Existing corporate roles may be retained. This does not grant corporate ownership or private school-record access. Verify MFA before changes.</p>
    <div className="my-3 grid gap-2 sm:grid-cols-2">{<RecordPagination items={snapshot.leads} renderItem={l=><div key={l.network} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold">{networkName(l.network)}</p><p className="font-bold">{l.leaderName??"Not appointed"}</p></div>} />}</div>
    <form className="khpos-network-form" onSubmit={e=>{e.preventDefault();void act({action:"set_leader",network,personId:leader,reference},"Network appointment updated.");}}>
     <label className="block min-w-0 space-y-1 text-sm font-semibold">Network<select className={field} value={network} onChange={e=>{setNetwork(e.target.value==="kns"?"kns":"partners");setLeader("");}}><option value="kns">KNS Network Guardian</option><option value="partners">Lead Pathfinder</option></select></label>
     <label className="space-y-1 text-sm font-semibold">Appointee<select className={field} value={leader} onChange={e=>setLeader(e.target.value)}><option value="">Remove appointment / leave vacant</option>{snapshot.people.filter(p=>p.role!=="vision_custodian").map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
     <label className="space-y-1 text-sm font-semibold">Documented appointment authority<input className={field} value={reference} onChange={e=>setReference(e.target.value)} maxLength={240} minLength={leader?6:0} required={Boolean(leader)} /></label>
     <button className={button} disabled={busy} type="submit">Save appointment</button>
    </form>
   </section>}
   {(snapshot.knsLead||snapshot.kns.length>0)&&<section className={panel}><h2 className="text-lg font-bold">KNS campuses</h2><p className="my-2 text-sm text-slate-600">Network Guardian oversees School Guardians directly, supported by assigned Pathfinders. Only explicitly registered campuses appear here.</p>
    {snapshot.vision&&<form className="khpos-network-form my-4 rounded-xl bg-slate-50 p-3" onSubmit={e=>{e.preventDefault();void act({action:"link_campus",campusId:campus,reference:campusRef},"Campus registered.");}}>
     <label className="space-y-1 text-sm font-semibold">Registered campus<select className={field} required value={campus} onChange={e=>setCampus(e.target.value)}><option value="">Select an active campus</option>{snapshot.campuses.map(c=><option key={c.id} value={c.id}>{c.school} — {c.name}</option>)}</select></label>
     <label className="space-y-1 text-sm font-semibold">KNS ownership or delegated oversight authority reference<input className={field} required minLength={6} maxLength={240} value={campusRef} onChange={e=>setCampusRef(e.target.value)}/></label>
     <button className={button} disabled={busy||!campus} type="submit">Register KNS campus</button>
    </form>}
    {portfolio(snapshot.kns,"kns",snapshot.knsLead)}
   </section>}
   {(snapshot.partnerLead||snapshot.partners.length>0)&&<section className={panel}><h2 className="text-lg font-bold">Independent partner schools</h2><p className="my-2 text-sm text-slate-600">Lead Pathfinder → assigned Pathfinders → partner schools. Active verified agreements are the existing source of truth.</p>{portfolio(snapshot.partners,"partners",snapshot.partnerLead)}</section>}
   <p className="text-xs text-slate-600">Network appointments do not change school accounts, financial permissions, contract terms or safeguarding responsibilities.</p>
  </>}
  {snapshot&&view==="supervision"&&(snapshot.knsLead||snapshot.kns.length>0)&&(!target||target.kind==="kns")&&<NetworkCampusOversight initialPortfolio={target?.id}/>}
  {snapshot?.partnerLead&&view==="supervision"&&(!target||target.kind==="partners")&&<NetworkPartnerOversight initialEngagement={target?.id}/>}
  {snapshot&&view==="launch"&&(snapshot.knsLead||Boolean(snapshot.viewer?.role))&&<CampusLaunchCentre initialProject={target?.kind==="launch"?target.id:undefined}/>}
  {snapshot?.knsLead&&view==="standard"&&<CampusReportStandard/>}
  {snapshot?.knsLead&&view==="operations"&&<NetworkOperationalIndicators/>}
 </main>;
}
