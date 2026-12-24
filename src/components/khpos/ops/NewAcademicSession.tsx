"use client";
import {useState} from "react";
type TermDates={start:string;end:string};
type Props={campuses:{id:string;name:string}[];suggestedSession:string;busy:boolean;onCreate:(payload:{mode:"create_session";campusId:string;sessionLabel:string;dates:TermDates[];confirmed:true})=>Promise<boolean>};
const names=["First Term","Second Term","Third Term"];
export function NewAcademicSession({campuses,suggestedSession,busy,onCreate}:Props){
 const [campus,setCampus]=useState(campuses.length===1?campuses[0].id:"");
 const [session,setSession]=useState(suggestedSession);
 const [dates,setDates]=useState<TermDates[]>([{start:"",end:""},{start:"",end:""},{start:"",end:""}]);
 const [saved,setSaved]=useState(false);
 const setDate=(i:number,k:keyof TermDates,v:string)=>{setSaved(false);setDates(prev=>prev.map((d,index)=>index===i?{...d,[k]:v}:d));};
 const valid=Boolean(campus&&/^\d{4}\/\d{4}$/.test(session)&&Number(session.slice(5))===Number(session.slice(0,4))+1&&dates.every((d,i)=>d.start&&d.end&&d.start<=d.end&&(i===0||dates[i-1].end<d.start)));
 return <details className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4">
  <summary className="cursor-pointer font-black text-brand-900">Prepare a new academic session (all three terms)</summary>
  <p className="mt-2 text-sm text-slate-700">Enter the approved dates once. All three terms are saved as drafts; you do not need to create them individually. Previous terms stay untouched.</p>
  <div className="mt-4 grid gap-3 sm:grid-cols-2">
   <label className="text-xs font-bold text-slate-700">Campus<select value={campus} onChange={e=>{setCampus(e.target.value);setSaved(false)}} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">Choose campus</option>{campuses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label className="text-xs font-bold text-slate-700">Academic session<input value={session} onChange={e=>{setSession(e.target.value);setSaved(false)}} placeholder="2027/2028" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"/></label>
  </div>
  <div className="mt-3 space-y-2">{dates.map((d,i)=><fieldset key={names[i]} className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-3"><legend className="px-1 text-xs font-bold">{names[i]}</legend>
   <label className="min-w-0 text-xs text-slate-700">Starts<input type="date" value={d.start} onChange={e=>setDate(i,"start",e.target.value)} className="mt-1 w-full min-w-0 rounded-lg border px-2 py-2 text-sm"/></label>
   <label className="min-w-0 text-xs text-slate-700">Ends<input type="date" value={d.end} onChange={e=>setDate(i,"end",e.target.value)} className="mt-1 w-full min-w-0 rounded-lg border px-2 py-2 text-sm"/></label></fieldset>)}</div>
  <button type="button" disabled={busy||!valid||saved} onClick={async()=>setSaved(await onCreate({mode:"create_session",campusId:campus,sessionLabel:session,dates,confirmed:true}))} className="mt-3 min-h-11 rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?"Saving…":saved?"Session calendar prepared":"Prepare all three terms"}</button>
  {saved&&<p role="status" className="mt-2 text-sm font-bold text-emerald-800">Calendar saved. Next, review the timetable beside First Term when the school is ready. No term has been activated.</p>}
  <p className="mt-3 text-xs text-slate-600">Before opening a new session: review the previous Third Term timetable, confirm learner promotions and subject choices in KSI, sync the approved roster, and review fee and holiday settings. None of those are changed by creating the calendar.</p>
 </details>;
}
