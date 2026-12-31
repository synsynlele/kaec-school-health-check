"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import {CENTRES,MODULES,subjectKey,parseMoney,validateInput,metrics,budgetVariance,type Field,type Kind,type ReviewRow,type ReviewInput} from "@/lib/khpos/hq-compounding";
type Member={user_id:string;display_name:string;status:string};
type Actual={status:string;id:string|null;allocations:{key:string;inflow:number;outflow:number}[]|null};
type Choice={id:string;label:string};
type Desk={rows:ReviewRow[];hasMore:boolean;page:number;pending:number;actual:Actual|null;choices:Choice[];attention:{kind:Kind;subject:string;due_on:string;status:string;owner_id:string}[];scopePending:number};
const field="w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900";
const button="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50";
const outline="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold disabled:opacity-50";
const money=(n:number,currency="NGN")=>new Intl.NumberFormat("en-NG",{style:"currency",currency}).format(n/100);
const today=()=>new Date(Date.now()+3600000).toISOString().slice(0,10);
const pct=(n:number|null|undefined)=>n==null?"Not assessable":n.toFixed(1)+"%";
const kindList=(scope:"finance"|"expansion")=>(Object.keys(MODULES) as Kind[]).filter(k=>MODULES[k].scope===scope);
const reviewFields=(kind:Kind)=>MODULES[kind].fields as readonly Field[];
const fresh=(kind:Kind,month:string)=>Object.fromEntries(reviewFields(kind).map(f=>[f.key,f.type==="month"?month:""]));
export function HqCompoundingDesk({scope,userId,aal,members}:{scope:"finance"|"expansion";userId:string;aal:string;members:Member[]}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [kind,setKind]=useState<Kind>(()=>kindList(scope)[0]);
 const [month,setMonth]=useState(()=>today().slice(0,7));
 const [desk,setDesk]=useState<Desk|null>(null);
 const [history,setHistory]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [open,setOpen]=useState(false);
 const [draft,setDraft]=useState<Record<string,string>>(()=>fresh(kind,month));
 const [owner,setOwner]=useState("");
 const [selected,setSelected]=useState<string|null>(null);
 const [note,setNote]=useState("");
 const eligible=aal==="aal2";
 const ownerName=(id:string)=>members.find(m=>m.user_id===id)?.display_name??"Former or unavailable member";
 async function request(kindParam:Kind,monthParam:string,historyParam:boolean,page=0,body?:unknown){
  if(!client)throw new Error("Sign-in unavailable.");
  const {data}=await client.auth.getSession();const token=data.session?.access_token;
  if(!token)throw new Error("Sign in to continue.");
  const response=await fetch("/api/khpos/hq/compounding?"+new URLSearchParams({kind:kindParam,month:monthParam,history:historyParam?"1":"0",page:String(page)}),{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error??"Review service unavailable.");
  return result as Desk;
 }
 function selectKind(next:Kind){setKind(next);setDesk(null);setError("");setNotice("");setOpen(false);setSelected(null);setHistory(false);setDraft(fresh(next,month));}
 async function load(page=0,showHistory=history){
  setBusy(true);setError("");setNotice("");setSelected(null);setDesk(null);setOpen(false);setHistory(showHistory);
  try{setDesk(await request(kind,month,showHistory,page));}catch(e){setError(e instanceof Error?e.message:"Unable to load.");}finally{setBusy(false);}
 }
 async function save(body:unknown,success:string){
  setBusy(true);setError("");setNotice("");
  try{await request(kind,month,history,0,body);setNotice(success);setSelected(null);setNote("");setOpen(false);setDesk(null);setDesk(await request(kind,month,history));}
  catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}
 }
 function showNew(row?:ReviewRow){
  if(row){setDraft(Object.fromEntries(reviewFields(kind).map(f=>[f.key,["money","signedMoney","optionalMoney","optionalSignedMoney"].includes(f.type)?(row.input[f.key]===null?"":String(Number(row.input[f.key])/100)):String(row.input[f.key]??"")])));setOwner(row.owner_id);}
  else{setDraft(fresh(kind,month));setOwner("");}
  setOpen(true);setSelected(null);setError("");
 }
 function displayValue(row:ReviewRow,f:Field){
  const v=row.input[f.key];
  if(["money","signedMoney","optionalMoney","optionalSignedMoney"].includes(f.type))return v===null?"Not assessed":money(Number(v),row.kind==="renewal"&&f.key==="price"?String(row.input.currency):"NGN");
  if(f.type==="select")return f.options?.find(o=>o[0]===v)?.[1]??String(v);
  if(f.type==="investment"||f.type==="campus")return desk?.choices.find(c=>c.id===v)?.label??String(v);
  if(row.kind==="independence"&&(f.key==="prior"||f.key==="proposed"))return (Number(v)/100).toFixed(2)+"%";
  return String(v??"—");
 }
 function title(row:ReviewRow){
  const i=row.input;
  if(row.kind==="renewal")return String(i.service);
  if(row.kind==="candidate")return String(i.name);
  if(row.kind==="independence"||row.kind==="investment"){const id=row.kind==="independence"?i.campus:i.proposal;return (desk?.choices.find(c=>c.id===id)?.label??String(id))+(row.kind==="independence"?" — Year "+i.year:" — "+i.month);}
  const key=row.kind==="budget"?"centre":"unit";return (reviewFields(row.kind).find(f=>f.key===key)?.options?.find(o=>o[0]===i[key])?.[1]??String(i[key]))+" — "+i.month;
 }
 function summary(row:ReviewRow){
  const m=metrics(row),a=desk?.actual?.allocations?.find(v=>v.key===row.input.centre)??null,variance=budgetVariance(row,a);
  if(row.kind==="budget")return <div className="text-sm space-y-1"><p>Planned receipts {money(Number(row.input.receipts))} · payments {money(Number(row.input.payments))}</p>{variance&&a?<><p>Verified receipts {money(a.inflow)} · payments {money(a.outflow)}</p><p>Receipts variance {money(variance.receipts)} · expenditure variance <strong className={variance.payments>0?"text-red-700":"text-emerald-800"}>{money(variance.payments)}</strong> (actual minus plan)</p></>:<p className="text-xs text-slate-600">Comparison requires a verified baseline and exact-month allocated cash review.</p>}{row.created_at.slice(0,10)>=String(row.input.month)+"-01"&&<p className="text-xs text-amber-800">Baseline recorded after month began; retrospective or late plan.</p>}</div>;
  if(row.kind==="investment"&&m&&"roic" in m)return <p className="text-sm">Period ROIC {pct(m.roic)} (not annualised) · cumulative net cash {money(m.netCash??0)}{m.overCommitment?" · Above recorded commitment":""}</p>;
  if(row.kind==="growth"&&m&&"closing" in m)return <p className="text-sm">Closing customers {m.closing} · same-cohort conversion {pct(m.conversion)} · opening-customer churn {pct(m.churn)} · marketing spend / new active customer {m.cac==null?"Not assessable":money(m.cac)}</p>;
  if(row.kind==="renewal")return <p className="text-sm">Expected payment {money(Number(row.input.estimate))} · {row.input.cadence} · {row.input.decision}</p>;
  if(row.kind==="portfolio"||row.kind==="candidate")return <p className="text-sm">Proposed stage: {row.input.stage}</p>;
  if(row.kind==="independence")return <p className="text-sm">Financial: {row.input.finance} · Operational: {row.input.operations} · additional vesting recommendation {(Number(row.input.proposed)/100).toFixed(2)}% (no equity issued)</p>;
  return null;
 }
 return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
  <h3 className="text-lg font-black">{scope==="finance"?"Compounding reviews":"Expansion & independence reviews"}</h3>
  <p className="text-sm text-slate-600">{scope==="finance"?"Compare evidence-based plans and results. Records are management reviews, never ledger entries, payments or spending authority.":"Track candidates and annual KNS campus milestones. Reviews do not approve campus activation, employment or equity issuance."}</p>
  <div className="flex flex-wrap gap-2">{kindList(scope).map(k=><button key={k} type="button" disabled={busy} className={kind===k?button:outline} aria-pressed={kind===k} onClick={()=>selectKind(k)}>{MODULES[k].label}</button>)}</div>
  <div className="flex flex-wrap items-end gap-2">{kind==="budget"&&<label className="text-xs font-bold">Calendar month<input type="month" className={field} value={month} disabled={busy} onChange={e=>{setMonth(e.target.value);setDesk(null);setOpen(false);}}/></label>}
   <button type="button" className={outline} disabled={busy} onClick={()=>void load()}>{desk?"Refresh":"Load "+MODULES[kind].label.toLowerCase()}</button>
   <button type="button" className={outline} disabled={busy||!desk} onClick={()=>void load(0,!history)}>{history?"Current versions":"Review history"}</button>
   <button type="button" className={button} disabled={busy||!desk||!eligible||history} onClick={()=>open?setOpen(false):showNew()}>{open?"Close form":"New review"}</button>
  </div>
  {!eligible&&<p className="text-xs text-amber-800">Verify your authenticator to submit or review records.</p>}
  {busy&&<p role="status" className="text-sm text-slate-600">Fetching or saving review records.</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {desk&&<>
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-bold">Weekly attention — {desk.scopePending??0} independent reviews pending</summary><p className="mt-2 text-xs text-slate-600">Current records with dates through the next seven days, including past dates (first 15). Confirm whether follow-up is necessary; these are not automatic reminders.</p>{desk.attention.map(a=><div key={a.kind+":"+a.subject} className="border-t pt-2 mt-2 text-xs"><strong>{MODULES[a.kind].label}</strong> · {a.subject} · {ownerName(a.owner_id)} · {a.due_on} · {a.status}</div>)}{!desk.attention.length&&<p className="mt-2 text-xs">No recorded dates in this window.</p>}</details>
    <p className="text-sm font-bold">{desk.pending??0} pending independent review(s) in this module.{history?" Showing historical versions.":" Showing current submitted or reviewed versions."}</p>
    {desk.actual&&<p className="rounded-lg bg-slate-50 p-3 text-xs">Actuals: {desk.actual.status}{desk.actual.id?" · Source "+desk.actual.id:""}</p>}
    {kind==="budget"&&!history&&desk.rows.length===CENTRES.length&&desk.rows.every(r=>r.status==="verified")&&<div className="rounded-lg bg-emerald-50 p-3 text-sm"><strong>Complete verified monthly plan</strong><p>Receipts {money(desk.rows.reduce((n,r)=>n+Number(r.input.receipts),0))} · payments {money(desk.rows.reduce((n,r)=>n+Number(r.input.payments),0))}</p>{desk.actual?.allocations&&<p>Actual receipts {money(desk.actual.allocations.reduce((n,r)=>n+r.inflow,0))} · actual payments {money(desk.actual.allocations.reduce((n,r)=>n+r.outflow,0))}</p>}</div>}
    {kind==="budget"&&<p className="text-xs text-slate-600">Submit one budget per cost centre for the selected month. Verified baselines are frozen; actuals come from the latest matching verified cash review, not campus cash. No variance is calculated from an incomplete month.</p>}
    {!desk.rows.length&&<p className="text-sm text-slate-600">No records in this view yet.</p>}
    {<RecordPagination preserveDrafts items={desk.rows} renderItem={row=><article className="space-y-2 rounded-xl border border-slate-200 p-3" key={row.id}>
      <div className="flex flex-wrap justify-between gap-2"><div className="min-w-0"><h4 className="font-bold break-words">{title(row)}</h4><p className="text-xs text-slate-600">Owner: {ownerName(row.owner_id)} · {row.created_at.slice(0,10)}</p></div><span className="text-xs font-bold capitalize">{row.status}</span></div>
      {row.due_on&&<p className={"text-xs "+(row.due_on<=today()?"text-amber-800":"text-slate-600")}>Recorded action/review date: {row.due_on}{row.due_on<=today()?" — check follow-up":""}</p>}
      {summary(row)}
      <details className="rounded-lg bg-slate-50 p-2"><summary className="cursor-pointer text-sm font-bold">Review evidence and inputs</summary><dl className="mt-2 space-y-2 text-xs">{reviewFields(row.kind).map(f=><div key={f.key}><dt className="font-bold">{f.label}</dt><dd className="whitespace-pre-wrap break-words">{displayValue(row,f)}</dd></div>)}{row.review_note&&<div><dt className="font-bold">Independent decision</dt><dd className="whitespace-pre-wrap break-words">{row.review_note} · {row.reviewed_at?.slice(0,10)} · {ownerName(row.reviewed_by??"")}</dd></div>}</dl></details>
      {!history&&row.status==="submitted"&&(eligible&&row.owner_id!==userId&&row.created_by!==userId?<button type="button" disabled={busy} className={outline} onClick={()=>{setSelected(selected===row.id?null:row.id);setNote("");}}>Independent review</button>:<p className="text-xs text-slate-600">A different authorised reviewer is required (not the submitter or owner).</p>)}
      {!history&&eligible&&row.status!=="submitted"&&!(kind==="budget"&&row.status==="verified")&&<button type="button" disabled={busy} className={outline} onClick={()=>showNew(row)}>New version</button>}
      {selected===row.id&&<div className="space-y-2"><label className="block text-xs font-bold">Decision evidence and next action<textarea value={note} maxLength={1500} className={field} onChange={e=>setNote(e.target.value)}/></label><div className="flex flex-wrap gap-2">{["verified","returned"].map(decision=><button type="button" key={decision} disabled={busy||note.trim().length<15} className={decision==="verified"?button:outline} onClick={()=>void save({action:"review",kind,id:row.id,decision,note},"Independent decision recorded.")}>{decision==="verified"?"Verify evidence":"Return for correction"}</button>)}</div></div>}
    </article>} />}
    {(desk.page>0||desk.hasMore)&&<div className="flex gap-2 items-center"><button type="button" className={outline} disabled={busy||desk.page===0} onClick={()=>void load(desk.page-1)}>Previous</button><span className="text-xs">Page {desk.page+1}</span><button type="button" className={outline} disabled={busy||!desk.hasMore||desk.page>=1000} onClick={()=>void load(desk.page+1)}>Next</button></div>}
  </>}
  {open&&desk&&eligible&&<form className="space-y-3 rounded-xl border border-emerald-200 p-3" onSubmit={e=>{
   e.preventDefault();
   try{const raw:ReviewInput={};for(const f of reviewFields(kind)){const v=draft[f.key]??"";if(["money","signedMoney","optionalMoney","optionalSignedMoney"].includes(f.type))raw[f.key]=f.type.startsWith("optional")&&!v.trim()?null:parseMoney(v,f.type==="signedMoney"||f.type==="optionalSignedMoney");else if(f.type==="count"){if(!/^\d+$/.test(v))throw new Error(f.label+" requires a whole number.");raw[f.key]=Number(v);}else raw[f.key]=v;}
    const input=validateInput(kind,raw);if(kind==="budget"&&input.month!==month)throw new Error("The budget month must match the selected month.");
    if(desk.rows.some(r=>r.subject===subjectKey(kind,input)&&(r.status==="submitted"||(kind==="budget"&&r.status==="verified"))))throw new Error("A pending record or frozen baseline already exists for this subject.");
    void save({action:"submit",kind,ownerId:owner,input},"Submitted for independent review.");
   }catch(e){setError(e instanceof Error?e.message:"Check input.");}
  }}>
   <h4 className="font-bold">Submit {MODULES[kind].label.toLowerCase()} review</h4>
   <label className="block text-xs font-bold">Accountable owner<select required className={field} value={owner} onChange={e=>setOwner(e.target.value)}><option value="">Select active HQ owner</option>{members.filter(m=>m.status==="active").map(m=><option value={m.user_id} key={m.user_id}>{m.display_name}</option>)}</select></label>
   <div className="grid gap-3 sm:grid-cols-2">{reviewFields(kind).map(f=>{
    const value=draft[f.key]??"",change=(v:string)=>setDraft(d=>({...d,[f.key]:v}));
    return <label className={"block min-w-0 text-xs font-bold "+(f.type==="note"?"sm:col-span-2":"")} key={f.key}>{f.label}
     {f.type==="select"?<select required className={field} value={value} onChange={e=>change(e.target.value)}><option value="">Select</option>{f.options?.map(o=><option value={o[0]} key={o[0]}>{o[1]}</option>)}</select>
      :f.type==="note"?<textarea required minLength={10} maxLength={1800} className={field} value={value} onChange={e=>change(e.target.value)}/>
      :f.type==="campus"||f.type==="investment"?<><input required list={"compounding-"+f.type} className={field} value={value} onChange={e=>change(e.target.value)} placeholder="Select or paste exact registered record ID"/><datalist id={"compounding-"+f.type}>{desk.choices.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</datalist></>
      :<input required={!f.type.startsWith("optional")} className={field} type={f.type==="month"||f.type==="date"?f.type:"text"} inputMode={f.type==="count"?"numeric":["money","signedMoney","optionalMoney","optionalSignedMoney"].includes(f.type)?"decimal":undefined} maxLength={f.type==="text"?140:undefined} value={value} onChange={e=>change(e.target.value)} disabled={kind==="budget"&&f.key==="month"}/>}
      {f.hint&&<span className="text-xs font-normal text-slate-600">{f.hint}</span>}
    </label>;
   })}</div>
   {kind==="independence"&&<p className="text-xs text-amber-800">100 basis points = 1%. 2,000 basis points = 20%. Follow the signed schedule; review does not grant equity.</p>}
   {kind==="investment"&&<p className="text-xs text-slate-600">Use documented external authorisation, cumulative cash amounts and verified period NOPAT/average invested capital. This does not authorise a payment.</p>}
   <button disabled={busy} className={button}>Submit for independent review</button>
  </form>}
 </section>;
}
