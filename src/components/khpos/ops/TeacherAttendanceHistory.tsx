"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Day={day:string;status:string;arrival:string|null;departure:string|null;reportingAt:string|null;scheduleKnown:boolean};
type Teacher={staff_id:string;name:string;present:number;punctual:number;late:number;absent:number;excused:number;unresolved:number;unclassified:number;classesScheduled:number;classesCheckedIn:number;classesMissed:number;missedClasses:{id:string;day:string;subject:string;className:string;start:string;end:string}[];days:Day[]};
const labels:Record<string,string>={punctual:"Punctual",late:"Late",absent:"Confirmed absence",excused:"Not expected / excused",expected:"Expected",unresolved:"Awaiting review",present_unclassified:"Present · punctuality unverified",unclassified:"Not classified"};
function bounds(mode:"week"|"month",selected:string){
  if(mode==="month"){
    const [y,m]=selected.split("-").map(Number);
    return {from:selected+"-01",to:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
  }
  const date=new Date(selected+"T00:00:00Z");
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  const from=date.toISOString().slice(0,10);
  date.setUTCDate(date.getUTCDate()+6);
  return {from,to:date.toISOString().slice(0,10)};
}
const time=(value:string|null)=>value?new Date(value).toLocaleTimeString("en-NG",{timeZone:"Africa/Lagos",hour:"2-digit",minute:"2-digit"}):"—";
function TeacherRecord({teacher,leadership}:{teacher:Teacher;leadership:boolean}){
  const counts=[["Days present",teacher.present],["Punctual",teacher.punctual],["Days late",teacher.late],["Confirmed absent",teacher.absent],["Awaiting review",teacher.unresolved],["Not expected / excused",teacher.excused]];
  return <article className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
    {leadership&&<h3 className="font-black break-words">{teacher.name}</h3>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">{counts.map(([label,count])=><div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3">
      <p className="text-xs font-semibold text-slate-600 break-words">{label}</p><p className="mt-1 text-2xl font-black tabular-nums">{count}</p>
    </div>)}</div>
    {teacher.unclassified>0&&<p className="text-xs text-slate-600">{teacher.unclassified} present day(s) have no verified arrival time or historical schedule. They are not counted as punctual or late.</p>}
    <div className="grid grid-cols-3 gap-2">{[["Scheduled classes",teacher.classesScheduled],["Class check-ins",teacher.classesCheckedIn],["Missed class check-ins",teacher.classesMissed]].map(([label,value])=><div className="min-w-0 rounded-xl border border-slate-200 p-2" key={label}><p className="text-xs text-slate-600 break-words">{label}</p><p className="font-black text-xl">{value}</p></div>)}</div>
    {!!teacher.missedClasses?.length&&<details className="rounded-xl border border-amber-200 p-3"><summary className="cursor-pointer font-bold text-sm">Missed class check-ins ({teacher.classesMissed})</summary><div className="mt-2 space-y-2">{teacher.missedClasses.map(lesson=><div key={lesson.id+lesson.day} className="rounded-lg bg-slate-50 p-2 text-sm"><b>{lesson.subject} · {lesson.className}</b><p>{lesson.day} · {time(lesson.start)}–{time(lesson.end)}</p></div>)}</div></details>}
    <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-bold">Daily records ({teacher.days.length})</summary>
      <div className="mt-3 space-y-2">{teacher.days.map(day=><div key={day.day} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-100 p-2 text-sm">
        <div><b>{day.day}</b><p className={day.status==="late"||day.status==="unresolved"?"text-amber-800":day.status==="absent"?"text-rose-800":"text-slate-700"}>{labels[day.status]??day.status}</p></div>
        <div className="text-xs text-slate-600">In: {time(day.arrival)} · Out: {time(day.departure)}{day.scheduleKnown&&<p>Reporting: {time(day.reportingAt)}</p>}</div>
      </div>)}</div>
    </details>
  </article>;
}
export function TeacherAttendanceHistory({organisationId,today,leadership=false,refresh=0}:{organisationId:string;today:string;leadership?:boolean;refresh?:number}){
  const [mode,setMode]=useState<"week"|"month">("month");
  const [month,setMonth]=useState(today.slice(0,7));
  const [day,setDay]=useState(today);
  const [page,setPage]=useState(0);
  const range=bounds(mode,mode==="month"?month:day);
  const requestKey=JSON.stringify([organisationId,leadership,range.from,range.to,page,refresh]);
  const [state,setState]=useState<{key:string;rows?:Teacher[];error?:string}>();
  useEffect(()=>{
    let live=true;
    const controller=new AbortController();
    void (async()=>{
      const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
      if(!session)throw new Error("Sign in to view attendance.");
      const response=await fetch("/api/khpos/ops/teacher-attendance/"+organisationId,{method:"POST",cache:"no-store",signal:controller.signal,
        headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({action:"history",input:{from:range.from,to:range.to,leadership,offset:page*50}})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error??"Attendance history unavailable.");
      if(live)setState({key:requestKey,rows:result.result});
    })().catch(error=>{if(live)setState({key:requestKey,error:error instanceof Error?error.message:"Attendance unavailable."});});
    return()=>{live=false;controller.abort();};
  },[organisationId,leadership,range.from,range.to,page,requestKey]);
  const current=state?.key===requestKey?state:undefined;
  return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <h2 className="text-lg font-black">{leadership?"Teacher attendance history":"My attendance record"}</h2>
    <p className="text-sm text-slate-600">School clock-in records, not class check-ins. Late days are included in days present. Historical schedules are not inferred; unresolved clock-ins require review. Published school breaks, days outside configured academic terms and approved leave are excluded from absence totals. Actual sign-ins stay recorded. Missed class check-ins are counted after the class window closes. This is evidence for review, not proof a lesson was not taught. No salary deduction is calculated.</p>
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex gap-1 rounded-xl border p-1">{(["week","month"] as const).map(value=><button type="button" key={value} aria-pressed={mode===value} onClick={()=>{setMode(value);setPage(0);}} className={"min-h-10 rounded-lg px-3 text-sm font-bold "+(mode===value?"bg-brand-700 text-white":"text-slate-700")}>{value==="week"?"Week":"Month"}</button>)}</div>
      {mode==="month"?<label className="grid gap-1 text-sm font-semibold">Select month<input type="month" value={month} max={today.slice(0,7)} onChange={event=>{if(event.target.value){setMonth(event.target.value);setPage(0);}}} className="min-h-11 rounded-xl border px-3"/></label>:<label className="grid gap-1 text-sm font-semibold">Choose a day in the week<input type="date" max={today} value={day} onChange={event=>{if(event.target.value){setDay(event.target.value);setPage(0);}}} className="min-h-11 rounded-xl border px-3"/></label>}
      <button type="button" onClick={()=>{setMonth(today.slice(0,7));setDay(today);setPage(0);}} className="min-h-11 rounded-xl border px-3 text-sm font-bold">Current {mode}</button>
    </div>
    <p className="text-xs text-slate-600">{range.from} — {range.to} · Lagos time</p>
    {current?.error?<p role="alert" className="text-sm text-rose-800">{current.error}</p>:!current?.rows?<p role="status" className="text-sm text-slate-600">Retrieving attendance records.</p>:current.rows.length===0?<p className="rounded-xl bg-slate-50 p-3 text-sm">No attendance evidence for this period yet.</p>:<>
      {current.rows.slice(0,50).map(teacher=><TeacherRecord key={teacher.staff_id} teacher={teacher} leadership={leadership}/>)}
      {leadership&&(page>0||current.rows.length>50)&&<nav aria-label="Attendance pages" className="flex justify-between"><button type="button" disabled={!page} onClick={()=>setPage(n=>n-1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-50">Previous</button><button type="button" disabled={current.rows.length<=50} onClick={()=>setPage(n=>n+1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-50">Next</button></nav>}
    </>}
  </section>;
}
