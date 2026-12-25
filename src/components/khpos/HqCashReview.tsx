"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import {cashPlan,CASH_WEEKS,lagosToday,parseNaira,reviewReadiness,validateCashReview,type CashReview} from "@/lib/khpos/hq-cash-review";

const fields=[["actualInflow","Actual receipts"],["actualOutflow","Actual payments"],["unrestricted","Unrestricted cash at close"],["restricted","Restricted cash at close"],["reserve","Approved reserve floor"]] as const;
const fieldClass="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950";
const btn="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const money=(kobo:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(kobo/100);

export function HqCashReview({userId,aal}:{userId:string;aal:string}) {
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [reviews,setReviews]=useState<CashReview[]|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [asOf,setAsOf]=useState(lagosToday);
 const [periodStart,setPeriodStart]=useState(()=>lagosToday().slice(0,7)+"-01");
 const [actuals,setActuals]=useState({actualInflow:"",actualOutflow:"",unrestricted:"",restricted:"",reserve:""});
 const [weeks,setWeeks]=useState(()=>Array.from({length:CASH_WEEKS},()=>({inflow:"",outflow:""})));
 const [evidence,setEvidence]=useState("");
 const [reviewNote,setReviewNote]=useState("");
 const [open,setOpen]=useState(false);

 const request=useCallback(async (body?:unknown,signal?:AbortSignal)=>{
   if(!client) throw new Error("Sign-in unavailable.");
   const {data}=await client.auth.getSession();
   const token=data.session?.access_token;
   if(!token) throw new Error("Sign in to continue.");
   const response=await fetch("/api/khpos/hq/cash-review",{method:body?"POST":"GET",
    headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},cache:"no-store",
    ...(body?{body:JSON.stringify(body)}:{}),signal});
   const result=await response.json();
   if(!response.ok || !result.ok) throw new Error(result.error??"Cash review unavailable.");
   return result as {reviews?:CashReview[];review?:CashReview};
 },[client]);
 const refresh=useCallback(async (signal?:AbortSignal)=>{
   try{const result=await request(undefined,signal); if(!signal?.aborted){setReviews(result.reviews??[]);setNotice("");}}
   catch(e){if(!signal?.aborted){setReviews(null);setNotice(e instanceof Error?e.message:"Cash review unavailable.");}}
 },[request]);
 useEffect(()=>{const controller=new AbortController();void refresh(controller.signal);return()=>controller.abort();},[refresh]);

 const row=reviews?.find(r=>r.id===selected)??reviews?.[0];
 const calculations=row?cashPlan(row.input):null;
 const readiness=row?reviewReadiness(row):null;
 const isVerifiedCurrent=readiness==="Ready for review" || readiness==="Below reserve";
 const isLatest=!!row && reviews?.[0]?.id===row.id;
 async function save(body:unknown){
   setBusy(true);setNotice("");
   try{
     const result=await request(body);
     setSelected(result.review?.id??null);
     setReviewNote("");
     if((body as {action?:string}).action==="submit"){setOpen(false);setEvidence("");setActuals({actualInflow:"",actualOutflow:"",unrestricted:"",restricted:"",reserve:""});setWeeks(Array.from({length:CASH_WEEKS},()=>({inflow:"",outflow:""})));}
     await refresh();
   }catch(e){setNotice(e instanceof Error?e.message:"Save failed.");}
   finally{setBusy(false);}
 }
 return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h3 className="text-lg font-black text-slate-950">Cash flow & reserves</h3>
     <p className="mt-1 text-sm text-slate-600">KAEC-NG corporate cash only. School finance remains separate. All amounts in naira.</p></div>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={()=>void refresh()} disabled={busy} className="rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-50">Refresh</button>
      <button type="button" onClick={()=>setOpen(!open)} disabled={busy||aal!=="aal2"||reviews===null} className={btn}>{open?"Close form":"New cash review"}</button>
    </div>
   </div>
   {aal!=="aal2"&&<p className="text-xs text-amber-800">Verify your authenticator in HQ before submitting or reviewing cash figures.</p>}
   {notice&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{notice}</p>}
   {reviews===null&&!notice&&<p role="status" aria-live="polite" className="text-sm text-slate-500">Fetching cash reviews.</p>}
   {reviews?.length===0&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No cash review yet. Enter reconciled figures and a conservative weekly forecast; unknown amounts must not be entered as zero.</p>}
   {row&&calculations&&<>
    <div className="flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{row.status==="verified"?"Independently verified":row.status==="returned"?"Returned":"Unverified submission"}</span>
      <span className="text-xs font-bold text-slate-600">{row.input.periodStart} to {row.input.asOf}{isLatest?" · latest snapshot":" · historical snapshot"}</span>
    </div>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
      {[
       ["Actual inflow",money(row.input.actualInflow)],["Actual outflow",money(row.input.actualOutflow)],["Net cash flow",money(calculations.net)],
       ["Unrestricted cash",money(row.input.unrestricted)],["Restricted cash",money(row.input.restricted)],["Reserve floor",money(row.input.reserve)],
       ["13-week minimum",money(calculations.minimum)],["Screened headroom",isLatest&&isVerifiedCurrent?money(calculations.projectedHeadroom):"Not verified/current"],
       ["Cash screen",isLatest?readiness??"Unavailable":"Historical"],
      ].map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-slate-200 p-3"><p className="text-xs text-slate-600">{label}</p><p className="mt-1 break-words text-base font-bold tabular-nums text-slate-900">{value}</p></div>)}
    </div>
    <p className="text-xs text-slate-600">Forecast balances are week-end estimates (not intra-week minima). Restricted cash is excluded. The screen is not authority to commit or pay funds; verify actual timing and refresh after changes.</p>
    <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-bold">13-week forecast and supporting evidence</summary>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">Week</th><th className="p-2">Receipts</th><th className="p-2">Payments</th><th className="p-2">Closing</th></tr></thead><tbody>
       {calculations.weeks.map(w=><tr key={w.start} className="border-t"><td className="p-2 whitespace-nowrap">{w.start} – {w.end}</td><td className="p-2 tabular-nums">{money(w.inflow)}</td><td className="p-2 tabular-nums">{money(w.outflow)}</td><td className={"p-2 font-bold tabular-nums "+(w.closing<row.input.reserve?"text-red-800":"")}>{money(w.closing)}</td></tr>)}
      </tbody></table></div>
      <p className="mt-3 break-words text-sm">{row.input.evidence}</p>
      {row.review_note&&<p className="mt-2 break-words text-xs text-slate-600">Review evidence: {row.review_note}</p>}
    </details>
    {row.status==="submitted"&&row.created_by!==userId&&aal==="aal2"&&<form key={row.id} className="space-y-2 rounded-xl border p-3" onSubmit={e=>e.preventDefault()}>
      <label className="block text-xs font-bold">Independent reconciliation / forecast review evidence<textarea required minLength={15} maxLength={1000} className={fieldClass} value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/></label>
      <div className="flex flex-wrap gap-2">
       <button type="button" className={btn} disabled={busy||reviewNote.trim().length<15} onClick={()=>void save({action:"review",id:row.id,decision:"verified",note:reviewNote})}>Verify snapshot</button>
       <button type="button" className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50" disabled={busy||reviewNote.trim().length<15} onClick={()=>void save({action:"review",id:row.id,decision:"returned",note:reviewNote})}>Return for correction</button>
      </div>
    </form>}
    {row.status==="submitted"&&row.created_by===userId&&<p className="text-xs text-amber-800">A different authorised finance reviewer must verify this submission.</p>}
    {reviews&&reviews.length>1&&<label className="block text-xs font-bold">Review history (latest 20)<select className={fieldClass} value={row.id} onChange={e=>{setSelected(e.target.value);setReviewNote("");}}>{reviews.map(r=><option key={r.id} value={r.id}>{r.input.asOf} · {r.status} · {r.created_at.slice(0,16).replace("T"," ")}</option>)}</select></label>}
   </>}
   {open&&aal==="aal2"&&<form className="space-y-4 rounded-xl border border-emerald-200 p-3" onSubmit={e=>{
      e.preventDefault();try{
        const input=validateCashReview({asOf,periodStart,...Object.fromEntries(fields.map(([key])=>[key,parseNaira(actuals[key])])),
         forecast:weeks.map(w=>({inflow:parseNaira(w.inflow),outflow:parseNaira(w.outflow)})),evidence});
        void save({action:"submit",input});
      }catch(error){setNotice(error instanceof Error?error.message:"Invalid input.");}
   }}>
     <h4 className="font-bold">New corporate cash review</h4>
     <p className="text-xs text-slate-600">Enter total cleared receipts and payments from reconciled corporate records, excluding internal transfers. Cash and reserves are as of the closing date. Do not count promised investment or unpaid invoices as actual cash.</p>
     <div className="grid gap-3 sm:grid-cols-2">
       <label className="space-y-1 text-xs font-bold">Actual period start<input required type="date" max={asOf} value={periodStart} onChange={e=>setPeriodStart(e.target.value)} className={fieldClass}/></label>
       <label className="space-y-1 text-xs font-bold">As-of date<input required type="date" max={lagosToday()} value={asOf} onChange={e=>setAsOf(e.target.value)} className={fieldClass}/></label>
       {fields.map(([key,label])=><label key={key} className="space-y-1 text-xs font-bold">{label} (₦)<input required inputMode="decimal" value={actuals[key]} className={fieldClass} onChange={e=>setActuals(a=>({...a,[key]:e.target.value}))}/></label>)}
     </div>
     <h4 className="font-bold">13-week conservative forecast</h4>
     <p className="text-xs text-slate-600">Week 1 begins the day after the as-of date. Use expected cleared receipts and payments from unrestricted corporate cash, including rent, payroll, subscriptions, debt and other commitments. Enter 0 only for confirmed zero.</p>
     <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-xs"><span>Week</span><span>Receipts (₦)</span><span>Payments (₦)</span>
      {weeks.map((w,i)=><div key={i} className="contents"><span className="font-bold">{i+1}</span>
       {(["inflow","outflow"] as const).map(key=><input key={key} aria-label={`Week ${i+1} ${key==="inflow"?"receipts":"payments"} in naira`} required inputMode="decimal" className={fieldClass} value={w[key]} onChange={e=>setWeeks(prev=>prev.map((week,j)=>j===i?{...week,[key]:e.target.value}:week))}/>)}</div>)}
     </div>
     <label className="block space-y-1 text-xs font-bold">Reconciliation and forecast evidence reference<textarea required minLength={15} maxLength={1000} value={evidence} onChange={e=>setEvidence(e.target.value)} className={fieldClass} placeholder="Statement date, reconciliation reference, forecast source and reserve approval; no account credentials"/></label>
     <button className={btn} disabled={busy}>{busy?"Submitting…":"Submit for independent verification"}</button>
   </form>}
 </section>;
}
