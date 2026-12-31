"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import {parseNaira} from "@/lib/khpos/hq-cash-review";
import {CAPITAL_FACTORS,CAPITAL_GATES,CAPITAL_STAGES,CAPITAL_THRESHOLD,CAPITAL_UNITS,validateCapitalInput,
 type CapitalCash,type CapitalInput,type CapitalRow,type CapitalView,type GateStatus} from "@/lib/khpos/hq-capital-review";
type Member={user_id:string;display_name:string;status:string};
type Desk={proposals:CapitalView[];history:CapitalRow[];cash:CapitalCash;page:number;hasMore:boolean};
type Draft={title:string;ownerId:string;unit:string;stage:string;kind:"discretionary"|"essential";amount:string;
 caseNote:string;alternative:string;risk:string;milestone:string;sources:string;gates:CapitalInput["gates"];scores:CapitalInput["scores"]};
const freshDraft=():Draft=>({title:"",ownerId:"",unit:"",stage:"",kind:"discretionary",amount:"",caseNote:"",alternative:"",risk:"",milestone:"",sources:"",
 gates:{evidence:"pending",legal:"pending",quality:"pending"},scores:{mission:null,return:null,execution:null,leverage:null,resilience:null}});
const field="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950";
const button="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const outline="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold disabled:opacity-50";
const money=(value:number|null)=>value===null?"Not available":new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(value/100);
const outcomes={submitted:"Submitted",advanced:"Advanced for formal review",deferred:"Deferred",declined:"Not recommended",escalated:"Escalated"};
const notes=[
 {key:"caseNote",label:"Investment case and cost / return basis",min:15,max:1800},
 {key:"alternative",label:"Alternative, including waiting",min:10,max:600},
 {key:"risk",label:"Downside and mitigation",min:10,max:800},
 {key:"milestone",label:"Milestone, target timing and stop / scale criteria",min:10,max:800},
 {key:"sources",label:"Evidence references and gate clearance basis",min:15,max:1200},
] as const;
export function HqCapitalDesk({userId,aal,members}:{userId:string;aal:string;members:Member[]}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [desk,setDesk]=useState<Desk|null>(null);
 const [draft,setDraft]=useState(freshDraft);
 const [open,setOpen]=useState(false);
 const [selected,setSelected]=useState<string|null>(null);
 const [note,setNote]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const ownerName=(id:string)=>members.find(m=>m.user_id===id)?.display_name??"Former or unavailable member";
 async function request(body?:unknown,page=0){
  if(!client)throw new Error("Sign-in unavailable.");
  const {data}=await client.auth.getSession();
  const token=data.session?.access_token;
  if(!token)throw new Error("Sign in to continue.");
  const response=await fetch("/api/khpos/hq/capital-review"+(body?"":"?page="+page),{method:body?"POST":"GET",cache:"no-store",
   headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error??"Capital review unavailable.");
  return result as {desk?:Desk;id?:string};
 }
 async function refresh(page=0){
  setBusy(true);setError("");setNotice("");setDesk(null);setSelected(null);setNote("");
  try{const value=await request(undefined,page);if(!value.desk)throw new Error("Capital register unavailable.");setDesk(value.desk);}
  catch(e){setError(e instanceof Error?e.message:"Capital register unavailable.");}
  finally{setBusy(false);}
 }
 async function save(body:unknown,message:string){
  setBusy(true);setError("");setNotice("");
  try{
   await request(body);
   setNotice(message);setDesk(null);setSelected(null);setNote("");
   if((body as {action:string}).action==="submit"){setOpen(false);setDraft(freshDraft());}
   const value=await request();
   if(!value.desk)throw new Error("Saved; refresh to see the register.");
   setDesk(value.desk);
  }catch(e){setError(e instanceof Error?e.message:"Capital review could not be saved.");}
  finally{setBusy(false);}
 }
 return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h3 className="text-lg font-black text-slate-950">Capital Allocation Desk</h3>
    <p className="mt-1 text-sm text-slate-600">Compare incremental KAEC-NG corporate funding requests. The proposed {CAPITAL_THRESHOLD}/100 threshold and mandatory gates identify candidates for formal review, not spending authority.</p></div>
   <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={()=>void refresh(desk?.page??0)} className={outline}>{desk?"Refresh review screens":"Load capital desk"}</button>
    <button type="button" disabled={busy||aal!=="aal2"||!desk} onClick={()=>setOpen(!open)} className={button}>{open?"Close proposal":"New proposal"}</button></div>
  </div>
  {busy&&<p role="status" aria-live="polite" className="text-sm text-slate-600">Fetching or saving capital review data.</p>}
  {error&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {aal!=="aal2"&&<p className="text-xs text-amber-800">Verify your authenticator before submitting or reviewing proposals.</p>}
  {desk&&<>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {[["Latest cash screen",desk.cash.status],["Corporate cash headroom",money(desk.cash.headroom)],["Snapshot date",desk.cash.asOf??"Not available"]].map(([label,value])=>
      <div key={label} className="min-w-0 rounded-xl border border-slate-200 p-3"><p className="text-xs text-slate-600">{label}</p><p className="mt-1 break-words font-bold tabular-nums">{value}</p></div>)}
   </div>
   <p className="text-xs text-slate-600">Headroom screens each request individually; advancing one does not reserve cash. Compare the combined requests, refresh the forecast and obtain formal authorisation before any commitment. KNS campus cash and client-school finances are excluded.</p>
   <p className="text-xs text-slate-600">Pending requests are ranked within each page (up to 25). Review other pages before making a portfolio-wide comparison.</p>
   <div className="space-y-2">
    <h4 className="font-bold">Pending proposals</h4>
    {!desk.proposals.length&&<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No pending proposals yet.</p>}
    {<RecordPagination preserveDrafts items={desk.proposals} renderItem={row=>{
      const independent=row.created_by!==userId&&row.owner_id!==userId&&aal==="aal2";
      return <article key={row.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
       <div className="flex flex-wrap items-start justify-between gap-2"><div><h5 className="font-bold">{row.input.title}</h5>
        <p className="text-xs text-slate-600">{CAPITAL_UNITS.find(u=>u.key===row.input.unit)?.label} · {ownerName(row.owner_id)} · {CAPITAL_STAGES.find(s=>s.key===row.input.stage)?.label}</p></div>
        <span className={"rounded-full px-2.5 py-1 text-xs font-bold "+(row.screen.verdict==="Ready for review"?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-900")}>{row.screen.verdict}</span></div>
       <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm"><span><strong>{money(row.input.amount)}</strong> requested</span><span>Score: <strong>{row.screen.score===null?"Unassessed":row.screen.score+"/100"}</strong></span></div>
       {!!row.screen.reasons.length&&<ul className="list-disc pl-5 text-xs text-slate-700">{row.screen.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>}
       <details className="rounded-lg bg-slate-50 p-3"><summary className="cursor-pointer text-sm font-bold">Evidence, gates and ratings</summary>
        <dl className="mt-2 space-y-2 text-xs">{notes.map(n=><div key={n.key}><dt className="font-bold">{n.label}</dt><dd className="whitespace-pre-wrap break-words">{row.input[n.key]}</dd></div>)}</dl>
        <div className="mt-3 text-xs grid gap-1 sm:grid-cols-2">{CAPITAL_GATES.map(g=><p key={g.key}>{g.label}: <strong>{row.input.gates[g.key]}</strong></p>)}
         {CAPITAL_FACTORS.map(f=><p key={f.key}>{f.label} ({f.weight}%): <strong>{row.input.scores[f.key]??"Unassessed"}</strong></p>)}</div>
       </details>
       {independent?<button type="button" className={outline} disabled={busy} onClick={()=>{setSelected(selected===row.id?null:row.id);setNote("");}}>{selected===row.id?"Close decision":"Record independent decision"}</button>
         :<p className="text-xs text-slate-600">A different authorised finance reviewer who is not the owner or submitter must decide.</p>}
       {selected===row.id&&independent&&<div className="space-y-2 border-t pt-3">
        <label className="block text-xs font-bold">Decision evidence and next action<textarea minLength={15} maxLength={1500} required value={note} className={field} onChange={e=>setNote(e.target.value)}/></label>
        <div className="flex flex-wrap gap-2">
         {row.input.kind==="essential"?<button type="button" className={button} disabled={busy||note.trim().length<15} onClick={()=>void save({action:"review",id:row.id,decision:"escalated",note},"Escalation recorded.")}>Record escalation</button>:<>
          <button type="button" className={button} disabled={busy||note.trim().length<15||row.screen.verdict!=="Ready for review"} onClick={()=>void save({action:"review",id:row.id,decision:"advanced",note},"Advanced for formal review only.")}>Advance for formal review</button>
          <button type="button" className={outline} disabled={busy||note.trim().length<15} onClick={()=>void save({action:"review",id:row.id,decision:"deferred",note},"Deferral recorded.")}>Defer</button>
          <button type="button" className={outline} disabled={busy||note.trim().length<15} onClick={()=>void save({action:"review",id:row.id,decision:"declined",note},"Recommendation declined.")}>Do not recommend</button>
         </>}
        </div>
       </div>}
      </article>;
    }} />}
   </div>
   {(desk.page>0||desk.hasMore)&&<div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy||desk.page===0} className={outline} onClick={()=>void refresh(desk.page-1)}>Previous</button>
      <span className="text-xs text-slate-600">Page {desk.page+1}</span>
      <button type="button" disabled={busy||!desk.hasMore||desk.page>=1000} className={outline} onClick={()=>void refresh(desk.page+1)}>Next</button>
    </div>}
   {desk.history.length>0&&<details className="rounded-xl border border-slate-200 p-3">
    <summary className="cursor-pointer font-bold text-sm">Recent independent decisions (up to 20)</summary>
    <div className="mt-2 space-y-3">{<RecordPagination items={desk.history} renderItem={row=><div key={row.id} className="border-t pt-2 text-sm">
      <p className="font-bold">{row.input.title} — {outcomes[row.status]}</p>
      <p className="text-xs text-slate-600">{money(row.input.amount)} · reviewed {row.reviewed_at?.slice(0,10)??"—"} · {row.review_screen?.verdict??"Unavailable"} at decision · cash snapshot {row.review_screen?.cash.asOf??"None"}</p>
      <p className="mt-1 break-words whitespace-pre-wrap text-xs">{row.review_note}</p>
    </div>} />}</div>
   </details>}
  </>}
  {open&&desk&&aal==="aal2"&&<form className="space-y-4 rounded-xl border border-emerald-200 p-3" onSubmit={e=>{
   e.preventDefault();try{const input=validateCapitalInput({...draft,amount:parseNaira(draft.amount)});void save({action:"submit",input},"Proposal submitted for independent screening.");}
   catch(err){setError(err instanceof Error?err.message:"Invalid proposal.");}
  }}>
   <h4 className="font-bold">New corporate capital request</h4>
   <p className="text-xs text-slate-600">Enter the total incremental corporate commitment, not funds already included in the 13-week forecast. For a correction, submit a new proposal after the previous one is decided.</p>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="space-y-1 text-xs font-bold sm:col-span-2">Title<input required minLength={4} maxLength={140} className={field} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
    <label className="space-y-1 text-xs font-bold">Accountable owner<select required className={field} value={draft.ownerId} onChange={e=>setDraft(d=>({...d,ownerId:e.target.value}))}><option value="">Select active HQ owner</option>{members.filter(m=>m.status==="active").map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
    <label className="space-y-1 text-xs font-bold">Business area<select required className={field} value={draft.unit} onChange={e=>setDraft(d=>({...d,unit:e.target.value}))}><option value="">Select area</option>{CAPITAL_UNITS.map(u=><option key={u.key} value={u.key}>{u.label}</option>)}</select></label>
    <label className="space-y-1 text-xs font-bold">Proposed portfolio stage<select required className={field} value={draft.stage} onChange={e=>setDraft(d=>({...d,stage:e.target.value}))}><option value="">Select stage</option>{CAPITAL_STAGES.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
    <label className="space-y-1 text-xs font-bold">Request type<select className={field} value={draft.kind} onChange={e=>setDraft(d=>({...d,kind:e.target.value==="essential"?"essential":"discretionary"}))}><option value="discretionary">Discretionary</option><option value="essential">Essential continuity / safety</option></select></label>
    <label className="space-y-1 text-xs font-bold">Incremental corporate funding (₦)<input required inputMode="decimal" value={draft.amount} className={field} onChange={e=>setDraft(d=>({...d,amount:e.target.value}))}/></label>
   </div>
   {notes.map(n=><label key={n.key} className="block space-y-1 text-xs font-bold">{n.label}<textarea required minLength={n.min} maxLength={n.max} value={draft[n.key]} className={field} onChange={e=>setDraft(d=>({...d,[n.key]:e.target.value}))}/></label>)}
   <fieldset className="space-y-2 rounded-xl border p-3"><legend className="px-1 text-sm font-bold">Mandatory gates</legend>
    <p className="text-xs text-slate-600">Only mark cleared when supported by evidence and the correct clearance. The independent reviewer checks the declared evidence.</p>
    {CAPITAL_GATES.map(g=><label key={g.key} className="grid sm:grid-cols-2 gap-1 items-center text-xs font-bold">{g.label}<select value={draft.gates[g.key]} className={field} onChange={e=>setDraft(d=>({...d,gates:{...d.gates,[g.key]:e.target.value as GateStatus}}))}><option value="pending">Pending / unknown</option><option value="pass">Cleared</option><option value="fail">Failed</option></select></label>)}
   </fieldset>
   <fieldset className="space-y-2 rounded-xl border p-3"><legend className="px-1 text-sm font-bold">Comparative ratings</legend>
    <p className="text-xs text-slate-600">Use 1 for weak, 3 for adequate, 5 for strong; leave unassessed when evidence is missing.</p>
    {CAPITAL_FACTORS.map(f=><label key={f.key} className="grid sm:grid-cols-2 gap-1 items-center text-xs font-bold">{f.label} ({f.weight}%)<select className={field} value={draft.scores[f.key]??""} onChange={e=>setDraft(d=>({...d,scores:{...d.scores,[f.key]:e.target.value===""?null:Number(e.target.value)}}))}><option value="">Unassessed</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label>)}
   </fieldset>
   <button className={button} disabled={busy}>{busy?"Submitting…":"Submit proposal"}</button>
  </form>}
 </section>;
}
