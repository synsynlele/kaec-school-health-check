"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Project={id:string;name:string;target_open_on:string;status:"preparing"|"paused"|"certified";template_version:number;pathfinder_user_id:string|null;portfolio_id:string|null;updated_at:string;certification_note:string;certified_at:string|null;verified:number;total:number};
type Gate={id:string;title:string;requirement:string;stage:string;sequence_no:number;status:"pending"|"submitted"|"returned"|"verified";due_on:string|null;evidence_reference:string;evidence_note:string;review_note:string;submitted_by:string|null;updated_at:string};
type Snapshot={vision:boolean;networkLead:boolean;projects:Project[];selected:string|null;gates:Gate[];pathfinders:{id:string;name:string}[];campuses:{id:string;name:string}[]};
const field="block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950";
const button="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const label="block space-y-1 text-sm font-semibold";
const statuses={pending:"Pending",submitted:"Awaiting review",returned:"Returned",verified:"Verified"};
export function CampusLaunchCentre({initialProject}:{initialProject?:string}={}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [data,setData]=useState<Snapshot|null>(null),[viewer,setViewer]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [create,setCreate]=useState(false),[name,setName]=useState(""),[date,setDate]=useState(""),[reference,setReference]=useState("");
 const [fields,setFields]=useState<Record<string,string>>({}),[filter,setFilter]=useState("all");
 const get=(key:string,fallback="")=>fields[key]??fallback;
 const set=(key:string,value:string)=>setFields(old=>({...old,[key]:value}));
 const request=useCallback(async(project?:string,payload?:Record<string,unknown>)=>{
  try{
   const session=(await client?.auth.getSession())?.data.session;
   if(!session?.access_token){setError("Sign in to access the Campus Launch Centre.");setData(null);return false;}
   setViewer(session.user.id);
   const url="/api/khpos/hq/networks/launch"+(project?"?projectId="+encodeURIComponent(project):"");
   const res=await fetch(url,{method:payload?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});
   const result=await res.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!res.ok||!result.ok||!result.snapshot){setError(result.error??"Campus launch could not load.");if(res.status===401||res.status===403)setData(null);return false;}
   setData(result.snapshot);setError("");return true;
  }catch{setError("Campus launch is unreachable. Please retry.");return false;}
 },[client]);
 useEffect(()=>{const timer=window.setTimeout(()=>{setBusy(true);void request(initialProject).finally(()=>setBusy(false));},0);return()=>window.clearTimeout(timer);},[request,initialProject]);
 const p=data?.projects.find(x=>x.id===data.selected);
 async function act(payload:Record<string,unknown>,message:string){
  setBusy(true);setNotice("");setError("");
  try{if(await request(p?.id,payload)){setNotice(message);setFields({});if(payload.action==="create"){setCreate(false);setName("");setDate("");setReference("");}}}
  finally{setBusy(false);}
 }
 const projectAction=(action:string,extra:Record<string,unknown>={})=>p&&void act({action,projectId:p.id,updatedAt:p.updated_at,...extra},"Launch project updated.");
 const gateAction=(g:Gate,action:string,extra:Record<string,unknown>)=>p&&void act({action,projectId:p.id,gateId:g.id,updatedAt:g.updated_at,...extra},"Readiness gate updated.");
 const gates=data?.gates.filter(g=>filter==="all"||(filter==="attention"?g.status!=="verified":g.status===filter))??[];
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6" id="campus-launch-centre">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-700">KNS Expansion</p><h2 className="text-xl font-bold">Campus Launch Centre</h2><p className="mt-1 text-sm text-slate-600">Plan a campus before it exists. Reuse the same launch standard, document readiness and certify only when all gates are verified.</p></div><button type="button" className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold" disabled={busy} onClick={()=>{setBusy(true);void request(p?.id).finally(()=>setBusy(false));}}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm text-slate-600">Fetching or saving launch records.</p>}
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {data?.vision&&<button type="button" className={button} disabled={busy} onClick={()=>setCreate(v=>!v)}>{create?"Close form":"New campus launch"}</button>}
  {data?.vision&&create&&<form className="khpos-network-form rounded-xl bg-slate-50 p-3" onSubmit={e=>{e.preventDefault();void act({action:"create",name,targetDate:date,reference},"Launch project created with the standard 12 gates.");}}>
   <label className={label}>Campus name<input className={field} value={name} onChange={e=>setName(e.target.value)} required minLength={4} maxLength={160} placeholder="e.g. KNS Ojo"/></label>
   <label className={label}>Target opening date<input className={field} type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
   <label className={label}>Authorised expansion decision reference<input className={field} value={reference} onChange={e=>setReference(e.target.value)} required minLength={6} maxLength={240}/></label>
   <button type="submit" className={button} disabled={busy}>Create launch project</button>
  </form>}
  {data&&!data.projects.length&&<p className="text-sm text-slate-600">No launch projects assigned. The Vision Custodian can create a planned campus without activating a school account.</p>}
  {data&&p&&<>
   <label className={label}>Launch project<select className={field} value={p.id} disabled={busy} onChange={e=>{setBusy(true);setFields({});setNotice("");void request(e.target.value).finally(()=>setBusy(false));}}>{data.projects.map(x=><option key={x.id} value={x.id}>{x.name} — {x.target_open_on}</option>)}</select></label>
   <div className="rounded-xl bg-slate-50 p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{p.name}</h3><span className="text-sm font-semibold">{p.status==="certified"?"Certified readiness":p.status==="paused"?"Paused":"Preparing"}</span></div><p className="mt-1 text-sm text-slate-600">Target: {p.target_open_on} · Launch standard v{p.template_version}</p><p className="mt-3 text-sm font-bold">{p.verified} of {p.total} gates independently verified</p><progress className="mt-2 h-3 w-full accent-emerald-700" value={p.verified} max={p.total||12} aria-label="Verified readiness gates"/>{p.certification_note&&<p className="mt-2 break-words text-sm">{p.certification_note}</p>}</div>
   {data.networkLead&&<details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Launch management</summary><div className="mt-3 grid gap-3">
    {p.status==="preparing"&&<>
     <label className={label}>Launch Pathfinder<select className={field} value={get("person",p.pathfinder_user_id??"")} onChange={e=>set("person",e.target.value)}><option value="">Unassigned</option>{data.pathfinders.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button type="button" className={button} disabled={busy||fields.person===undefined} onClick={()=>projectAction("assign",{personId:get("person")})}>Save assignment</button>
     <label className={label}>Revised target date<input type="date" className={field} value={get("target",p.target_open_on)} onChange={e=>set("target",e.target.value)}/></label><button type="button" className={button} disabled={busy||!fields.target} onClick={()=>projectAction("retarget",{targetDate:get("target")})}>Update target date</button>
     {data.vision&&!p.portfolio_id&&<><label className={label}>Link registered KNS campus<select className={field} value={get("portfolio")} onChange={e=>set("portfolio",e.target.value)}><option value="">Select authorised campus</option>{data.campuses.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button type="button" className={button} disabled={busy||!get("portfolio")} onClick={()=>projectAction("link",{portfolioId:get("portfolio")})}>Link campus</button></>}
     {p.portfolio_id&&<p className="text-sm text-slate-600">Registered campus linked.</p>}
    </>}
    {p.status!=="paused"&&<><label className={label}>Reason to pause<textarea rows={2} className={field} value={get("pause")} onChange={e=>set("pause",e.target.value)} maxLength={1500}/></label><button type="button" className={button} disabled={busy||get("pause").trim().length<15} onClick={()=>projectAction("pause",{note:get("pause")})}>Pause / withdraw readiness certification</button></>}
    {data.vision&&p.status==="paused"&&<button type="button" className={button} disabled={busy} onClick={()=>projectAction("resume")}>Resume and reverify gates</button>}
   </div></details>}
   <label className={label}>Filter gates<select className={field} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All 12 gates</option><option value="attention">Needs attention</option><option value="submitted">Awaiting review</option><option value="verified">Verified</option></select></label>
   <div className="khpos-network-card-grid">{gates.map(g=><article key={g.id} className="space-y-2 rounded-xl border border-slate-200 p-3 sm:p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-bold text-brand-700">{g.stage}</p><h3 className="font-bold">{g.sequence_no}. {g.title}</h3></div><span className="text-xs font-semibold">{statuses[g.status]}</span></div>
    <p className="text-sm text-slate-600">{g.requirement}</p><p className="text-xs text-slate-600">Due: {g.due_on??"Not scheduled"}</p>
    {p.status==="preparing"&&data.networkLead&&<div className="flex flex-wrap items-end gap-2"><label className={label}>Milestone deadline<input type="date" className={field} value={get(g.id+"due",g.due_on??"")} onChange={e=>set(g.id+"due",e.target.value)}/></label><button type="button" className={button} disabled={busy||fields[g.id+"due"]===undefined} onClick={()=>gateAction(g,"set_due",{dueOn:get(g.id+"due")})}>Save deadline</button></div>}
    {g.evidence_reference&&<p className="break-words text-sm"><strong>Evidence:</strong> {g.evidence_reference} · {g.evidence_note}</p>}{g.review_note&&<p className="break-words text-sm"><strong>Review:</strong> {g.review_note}</p>}
    {p.status==="preparing"&&(g.status==="pending"||g.status==="returned")&&<details className="rounded-xl bg-slate-50 p-3"><summary className="cursor-pointer text-sm font-semibold">Submit readiness evidence</summary><div className="mt-2 space-y-2"><label className={label}>Document reference<input className={field} value={get(g.id+"evidence")} onChange={e=>set(g.id+"evidence",e.target.value)} maxLength={500}/></label><label className={label}>Evidence and outcome<textarea className={field} rows={3} value={get(g.id+"note")} onChange={e=>set(g.id+"note",e.target.value)} maxLength={2000}/></label><button className={button} type="button" disabled={busy||get(g.id+"evidence").trim().length<6||get(g.id+"note").trim().length<15} onClick={()=>gateAction(g,"submit",{evidence:get(g.id+"evidence"),note:get(g.id+"note")})}>Submit evidence</button></div></details>}
    {p.status==="preparing"&&g.status==="submitted"&&data.networkLead&&g.submitted_by!==viewer&&<div className="space-y-2 rounded-xl bg-slate-50 p-3"><label className={label}>Independent review reason<textarea className={field} rows={2} value={get(g.id+"review")} onChange={e=>set(g.id+"review",e.target.value)} maxLength={1500}/></label><div className="flex flex-wrap gap-2">{(["verify","return"] as const).map(a=><button key={a} type="button" className={button} disabled={busy||get(g.id+"review").trim().length<15} onClick={()=>gateAction(g,a,{note:get(g.id+"review")})}>{a==="verify"?"Verify gate":"Return for correction"}</button>)}</div></div>}
   </article>)}</div>
   {data.vision&&p.status==="preparing"&&<div className="space-y-3 rounded-xl border border-emerald-200 p-4"><h3 className="font-bold">Final opening readiness certification</h3><p className="text-sm text-slate-600">All gates and a linked campus are mandatory. Certification does not activate a school or replace official approval.</p><label className={label}>Decision and authority reference<textarea rows={3} className={field} value={get("certify")} onChange={e=>set("certify",e.target.value)} maxLength={1500}/></label><button type="button" className={button} disabled={busy||p.verified!==12||p.total!==12||!p.portfolio_id||get("certify").trim().length<15} onClick={()=>{if(window.confirm("Certify this campus as internally ready to open?"))projectAction("certify",{note:get("certify")});}}>Certify opening readiness</button></div>}
  </>}
  <p className="text-xs text-slate-600">Use references to verified documents, not confidential learner information. The launch template replicates requirements only; it does not clone records, staff permissions or school configuration.</p>
 </section>;
}
