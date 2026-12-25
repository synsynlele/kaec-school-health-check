"use client";
import {useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import {lagosToday} from "@/lib/khpos/hq-cash-review";
type Campus = {id:string;school:string;campus:string};
type Summary = {school:string;campus:string;from:string;to:string;
 feeReceipts:number|null;otherIncome:number|null;expenses:number|null;netCashFlow:number|null;ledgerCash:number|null;overdueFees:number|null;
 entries:number;invoices:number;unreconciled:number;reconciliationComplete:boolean;accountCount:number};
const money=(amount:number|null)=>typeof amount==="number"&&Number.isFinite(amount)
  ?new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(amount/100):"Unavailable";
const field="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950";
const button="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
export function HqCampusFinanceSummary(){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [campuses,setCampuses]=useState<Campus[]|null>(null);
 const [portfolio,setPortfolio]=useState("");
 const [from,setFrom]=useState(()=>lagosToday().slice(0,7)+"-01");
 const [to,setTo]=useState(lagosToday);
 const [summary,setSummary]=useState<Summary|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function get(query:string){
   if(!client)throw new Error("Sign-in unavailable.");
   const {data}=await client.auth.getSession();
   if(!data.session?.access_token)throw new Error("Sign in to continue.");
   const response=await fetch("/api/khpos/hq/campus-finance"+query,{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
   const result=await response.json();
   if(!response.ok||!result.ok)throw new Error(result.error??"Campus finance unavailable.");
   return result.data as {campuses?:Campus[];summary?:Summary};
 }
 async function loadCampuses(){
   setBusy(true);setError("");setSummary(null);setCampuses(null);setPortfolio("");
   try{const result=await get("");setCampuses(result.campuses??[]);setPortfolio(result.campuses?.[0]?.id??"");}
   catch(e){setError(e instanceof Error?e.message:"Campus list unavailable.");}
   finally{setBusy(false);}
 }
 async function loadSummary(){
   setBusy(true);setError("");setSummary(null);
   try{const result=await get("?"+new URLSearchParams({portfolio,from,to}).toString());
     if(!result.summary)throw new Error("Campus ledger summary unavailable.");
     setSummary(result.summary);}
   catch(e){setError(e instanceof Error?e.message:"Campus summary could not be loaded.");}
   finally{setBusy(false);}
 }
 return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
   <div className="flex flex-wrap justify-between gap-3">
     <div><h3 className="text-lg font-black text-slate-950">KNS campus financial intelligence</h3>
       <p className="mt-1 text-sm text-slate-600">Read-only summaries from existing campus ledgers. No transaction duplication or aggregation into KAEC-NG corporate cash.</p></div>
     <button type="button" onClick={()=>void loadCampuses()} className={button} disabled={busy}>{campuses===null?"Load authorised campuses":"Refresh campus access"}</button>
   </div>
   {busy&&<p role="status" aria-live="polite" className="text-sm text-slate-600">Fetching authorised finance data.</p>}
   {error&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
   {campuses?.length===0&&<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No active KNS portfolio with an existing school custodian finance appointment is available to this account.</p>}
   {!!campuses?.length&&<form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void loadSummary();}}>
     <label className="space-y-1 text-xs font-bold sm:col-span-2">Campus<select required className={field} value={portfolio} disabled={busy} onChange={e=>{setPortfolio(e.target.value);setSummary(null);}}>
       {campuses.map(c=><option key={c.id} value={c.id}>{c.school} — {c.campus}</option>)}
     </select></label>
     <label className="space-y-1 text-xs font-bold">From<input required type="date" value={from} max={to} disabled={busy} className={field} onChange={e=>{setFrom(e.target.value);setSummary(null);}}/></label>
     <label className="space-y-1 text-xs font-bold">To<input required type="date" value={to} max={lagosToday()} min={from} disabled={busy} className={field} onChange={e=>{setTo(e.target.value);setSummary(null);}}/></label>
     <button className={button} disabled={busy||!portfolio}>Read campus ledger</button>
   </form>}
   {summary&&<>
     <div className="flex flex-wrap gap-2 items-center"><h4 className="font-bold">{summary.campus}</h4><span className="text-xs text-slate-600">{summary.from} to {summary.to}</span></div>
     {!summary.accountCount&&<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No ledger accounts available for this period. A missing record is not a confirmed zero cash balance.</p>}
     {summary.accountCount>0&&<p className={"rounded-xl p-3 text-sm "+(summary.reconciliationComplete&&summary.unreconciled===0?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-900")}>{summary.reconciliationComplete&&summary.unreconciled===0?"Ledger reconciled through the reporting date.":"Reconciliation incomplete; recorded amounts are not verified bank cash."} {summary.entries} posted entries; {summary.unreconciled} unreconciled.</p>}
     {summary.entries===0&&<p className="text-xs text-slate-600">No posted entries in this period. This is a record coverage warning, not proof of no activity.</p>}
     <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
      {[
       ["Recorded fee receipts",summary.feeReceipts],["Recorded other income",summary.otherIncome],["Recorded expenses",summary.expenses],
       ["Recorded net cash flow",summary.netCashFlow],["Ledger closing balance",summary.ledgerCash],["Overdue fee balances",summary.overdueFees],
      ].map(([title,value])=><div key={String(title)} className="min-w-0 rounded-xl border p-3"><p className="text-xs text-slate-600">{title}</p>
        <p className="mt-1 break-words font-bold tabular-nums">{money(typeof value==="number"?value:null)}</p></div>)}
     </div>
     <p className="text-xs text-slate-600">Canonical ledger calculations include corrections and exclude internal transfers from cash flow. Ledger closing balance is not unrestricted cash or authority to spend, and it is not added to corporate funds.</p>
   </>}
 </section>;
}
