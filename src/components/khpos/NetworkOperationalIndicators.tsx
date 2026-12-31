"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useCallback,useEffect,useMemo,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Campus={portfolioId:string;schoolId:string;school:string;campus:string;learnerRegister:{activeRoster:number;morningPresent:number;morningLate:number;morningAbsent:number;morningUnmarked:number;closingPresent:number;closingUnaccounted:number;earlyDepartures:number};staff:{checkedInToday:number;checkedOutToday:number;presenceRecords7d:number};lessons:{recorded:number;completed:number;partial:number;notHeld:number;other:number};targets:{due:number;verifiedDelivered:number;recovery:number};hqls:{full:number;walkthroughs:number};reports:{due7d:number;accepted7d:number;awaitingReview:number;overdue:number}};
type Period={period_start:string;period_end:string;fee_income:number;other_income:number;operating_expenses:number;cash_available:number;outstanding_fees:number;learner_count:number};
type Financial={schoolId:string;school:string;status:string;period?:Period};
type Snapshot={from:string;to:string;campuses:Campus[];financial:Financial[]};
const money=(n:number)=>"₦"+new Intl.NumberFormat("en-NG",{maximumFractionDigits:0}).format(n);
export function NetworkOperationalIndicators(){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[finance,setFinance]=useState(false);
 const load=useCallback(async(includeFinance:boolean)=>{
  setBusy(true);setError("");
  try{
   const token=(await client?.auth.getSession())?.data.session?.access_token;
   if(!token){setData(null);setError("Sign in to view operational indicators.");return;}
   const res=await fetch("/api/khpos/hq/networks/operations"+(includeFinance?"?finance=1":""),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   const result=await res.json() as {ok?:boolean;snapshot?:Snapshot;error?:string};
   if(!res.ok||!result.ok||!result.snapshot){if(res.status===401||res.status===403)setData(null);setError(result.error??"Operational indicators unavailable.");return;}
   setData(result.snapshot);setFinance(includeFinance);
  }catch{setError("Operational indicators could not load. Please retry.");}finally{setBusy(false);}
 },[client]);
 useEffect(()=>{const timer=window.setTimeout(()=>void load(false),0);return()=>window.clearTimeout(timer);},[load]);
 const line=(label:string,value:number)=> <div key={label} className="flex min-w-0 items-baseline justify-between gap-2 text-sm"><span className="text-slate-600">{label}</span><strong className="shrink-0 tabular-nums">{value}</strong></div>;
 return <section className="khpos-network-panel khpos-interface-card space-y-4 p-3 sm:p-5 lg:p-6">
  <div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-xl font-bold">KNS operational indicators</h2><p className="mt-1 text-sm text-slate-600">Recorded learner and staff attendance, teaching delivery, HQLS observation and reports, scoped to registered campuses.</p></div><button className="min-h-11 rounded-xl border px-3 text-sm font-bold" disabled={busy} onClick={()=>void load(finance)}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm">Fetching operational indicators.</p>}{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {data&&<>
   <p className="text-xs font-semibold text-slate-600">Nigeria school dates: {data.from} to {data.to} inclusive.</p>
   {!data.campuses.length&&<p className="text-sm text-slate-600">No active KNS campuses in your network.</p>}
   {<RecordPagination items={data.campuses} renderItem={c=><article key={c.portfolioId} className="space-y-3 rounded-xl border p-3 sm:p-4"><h3 className="font-bold">{c.campus}</h3><p className="text-xs text-slate-600">{c.school}</p><div className="khpos-network-metric-grid">
    <div className="space-y-1 rounded-xl bg-slate-50 p-3"><h4 className="font-semibold">Staff presence</h4>{line("Checked in today",c.staff.checkedInToday)}{line("Checked out today",c.staff.checkedOutToday)}{line("Presence records in period",c.staff.presenceRecords7d)}</div>
    <div className="space-y-1 rounded-xl bg-slate-50 p-3"><h4 className="font-semibold">Learner register today</h4>{line("Active roster",c.learnerRegister.activeRoster)}{line("Morning present",c.learnerRegister.morningPresent)}{line("Morning late",c.learnerRegister.morningLate)}{line("Marked absent",c.learnerRegister.morningAbsent)}{line("Not yet marked",c.learnerRegister.morningUnmarked)}{line("Closing present",c.learnerRegister.closingPresent)}{line("Closing unaccounted",c.learnerRegister.closingUnaccounted)}{line("Recorded early departures",c.learnerRegister.earlyDepartures)}</div>
    <div className="space-y-1 rounded-xl bg-slate-50 p-3"><h4 className="font-semibold">Recorded lessons</h4>{line("Sessions recorded",c.lessons.recorded)}{line("Completed",c.lessons.completed)}{line("Partial",c.lessons.partial)}{line("Not held",c.lessons.notHeld)}{line("Other / not yet classified",c.lessons.other)}</div>
    <div className="space-y-1 rounded-xl bg-slate-50 p-3"><h4 className="font-semibold">Academic targets and HQLS</h4>{line("Dated targets due in period",c.targets.due)}{line("Verified delivery or recovery",c.targets.verifiedDelivered)}{line("Missed / partial / recovery needed",c.targets.recovery)}{line("Full HQLS observations",c.hqls.full)}{line("HQLS walkthroughs",c.hqls.walkthroughs)}</div>
    <div className="space-y-1 rounded-xl bg-slate-50 p-3"><h4 className="font-semibold">Reporting accountability</h4>{line("Recorded reports due in period",c.reports.due7d)}{line("Accepted",c.reports.accepted7d)}{line("Awaiting review (all dates)",c.reports.awaitingReview)}{line("Overdue (all dates)",c.reports.overdue)}</div>
   </div></article>} />}
   <p className="text-xs text-slate-600">These are actual recorded counts, not attendance rates or learning outcomes. Unmarked attendance and unrecorded lessons are not treated as absences. Undated or organisation-wide records are excluded from campus figures.</p>
   <div className="space-y-3 border-t pt-4"><h3 className="font-bold">Latest approved school financial statements</h3><p className="text-sm text-slate-600">Organisation-wide, not campus-level results. Existing school finance authority is still required. No learner names, account numbers or draft financial figures are exposed.</p>
    <button type="button" className="min-h-11 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white disabled:opacity-50" disabled={busy} onClick={()=>void load(true)}>{finance?"Refresh approved statements":"View authorised approved statements"}</button>
    {finance&&<RecordPagination items={data.financial} renderItem={f=><article key={f.schoolId} className="space-y-2 rounded-xl border p-3"><h4 className="font-bold">{f.school}</h4>{f.status==="approved"&&f.period?<><p className="text-xs text-slate-600">Approved period: {f.period.period_start} to {f.period.period_end}</p><div className="khpos-network-metric-grid">{[["Fee income",f.period.fee_income],["Other income",f.period.other_income],["Operating expenses",f.period.operating_expenses],["Operating result",f.period.fee_income+f.period.other_income-f.period.operating_expenses],["Cash available",f.period.cash_available],["Outstanding fees",f.period.outstanding_fees]].map(([label,value])=><div key={label} className="rounded-lg bg-slate-50 p-2"><span className="block text-xs">{label}</span><strong>{money(Number(value))}</strong></div>)}</div></>:<p className="text-sm text-slate-600">{f.status==="restricted"?"Existing school finance authority required.":f.status==="no_approved_period"?"No approved financial statement available.":"Statement temporarily unavailable."}</p>}</article>} />}
   </div>
  </>}
 </section>;
}
