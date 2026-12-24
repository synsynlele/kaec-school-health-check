"use client";
import { useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { TeachingAssignmentRollover } from "./TeachingAssignmentRollover";
import { SimpleTermSetup } from "./SimpleTermSetup";

type Term={id:string;name:string;session:string;status:string;start:string;end:string;organisationWide:boolean};
type Campus={id:string;name:string;terms:Term[]};
type Slot={sourceId:string;weekday:number;start:string;end:string;room:string|null;class:string;section:string|null;subject:string;teacher:string;groupLabel:string|null;status:"ready"|"already"|"review";reason:string};
type Preview={source:Term;target:Term;rows:Slot[];token:string};
type Batch={action:"copy";campus:string;source:string;target:string;request:string;token:string;ids:string[];confirmed:true};
const days=["","Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const control="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button="min-h-11 rounded-lg border border-brand-600 px-3 py-2 text-sm font-bold text-brand-800 disabled:opacity-50";
export function TimetableRollover({school,onCopied}:{school:string;onCopied:()=>void}) {
  const [options,setOptions]=useState<Campus[]|null>(null);
  const [campus,setCampus]=useState("");const [source,setSource]=useState("");const [target,setTarget]=useState("");
  const [preview,setPreview]=useState<Preview|null>(null);const [selected,setSelected]=useState<string[]>([]);
  const [confirmed,setConfirmed]=useState(false);const [limit,setLimit]=useState(50);
  const [busy,setBusy]=useState(false);const [notice,setNotice]=useState("");
  const [pending,setPending]=useState<Batch|null>(null);
  const lock=useRef(false);
  const endpoint="/api/khpos/ops/timetable-rollover/"+school;
  function clear() {setPreview(null);setSelected([]);setConfirmed(false);setLimit(50);setPending(null);}
  async function call(payload?:object) {
    const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
    if (!session?.access_token) throw new Error("Sign in to prepare the timetable.");
    const response=await fetch(endpoint,{method:payload?"POST":"GET",cache:"no-store",
      headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
      body:payload?JSON.stringify(payload):undefined});
    const data=await response.json().catch(()=>null);
    if (!response.ok || !data) throw new Error(data?.error??"Timetable request did not finish.");
    return data;
  }
  async function run(action:()=>Promise<void>) {
    if(lock.current)return;lock.current=true;setBusy(true);setNotice("");
    try {await action();} catch(e){setNotice(e instanceof Error?e.message:"Timetable request did not finish.");}
    finally {lock.current=false;setBusy(false);}
  }
  const scope={campus,source,target};
  function loadPreview() {return run(async()=>{clear();const data=await call({action:"preview",...scope});setPreview(data.result);});}
  function copy() {return run(async()=>{
    if(!preview||!confirmed||!selected.length)return;
    const request=pending??{action:"copy",...scope,request:crypto.randomUUID(),token:preview.token,ids:[...selected],confirmed:true};
    setPending(request);
    const data=await call(request);
    setPending(null);setConfirmed(false);setSelected([]);setPreview(null);
    setNotice(`${data.result.copied} weekly slots copied. Review a fresh preview for any remaining slots. Nothing was published.`);
    onCopied();
  });}
  const terms=options?.find(c=>c.id===campus)?.terms??[];
  const previous=terms.find(t=>t.id===source);
  const choices=terms.filter(t=>t.id!==source&&["active","draft"].includes(t.status)&&previous&&t.start>previous.end&&t.session===previous.session);
  const ready=preview?.rows.filter(r=>r.status==="ready")??[];
  const locked=busy||Boolean(pending);
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <h2 className="text-xl font-black">Reuse a previous weekly timetable</h2>
    <p className="text-sm text-slate-600">Review one campus and two terms. Only matching, approved destination streams and conflict-free weekly slots can be copied. Classes, marks, exams and attendance keep their history.</p>
    {!options?<button type="button" className={button} disabled={busy} onClick={()=>void run(async()=>{setOptions((await call()).campuses??[]);})}>{busy?"Checking…":"Choose terms"}</button>
      :options.length===0?<p className="text-sm text-slate-600">No campus timetable reuse appointment is available.</p>
      :<div className="grid gap-2 sm:grid-cols-3">
        <label className="grid gap-1 text-sm font-semibold">Campus<select className={control} value={campus} disabled={locked} onChange={e=>{setCampus(e.target.value);setSource("");setTarget("");clear();}}>
          <option value="">Choose campus</option>{options.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Previous term<select className={control} value={source} disabled={locked||!campus} onChange={e=>{setSource(e.target.value);setTarget("");clear();}}>
          <option value="">Choose previous term</option>{terms.filter(t=>["active","closed"].includes(t.status)).map(t=><option key={t.id} value={t.id}>{t.session} · {t.name} · {t.start}–{t.end}{t.organisationWide?" · School-wide":""}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-semibold">Destination term<select className={control} value={target} disabled={locked||!source} onChange={e=>{setTarget(e.target.value);clear();}}>
          <option value="">Choose next term</option>{choices.map(t=><option key={t.id} value={t.id}>{t.name} · {t.start}–{t.end}{t.organisationWide?" · School-wide":""}</option>)}</select></label>
      </div>}
    {campus&&source&&target&&<SimpleTermSetup key={"simple"+campus+source+target} school={school} scope={scope} onPrepared={onCopied}/>}
    {campus&&source&&target&&<details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-bold">Advanced assignment reuse</summary><TeachingAssignmentRollover key={campus+source+target} school={school} scope={scope}/></details>}
    {options&&options.length>0&&<button type="button" className={button} disabled={locked||!campus||!source||!target} onClick={()=>void loadPreview()}>Preview weekly slots</button>}
    {preview&&<div className="space-y-3">
      <p className="text-sm font-semibold">{preview.source.name} → {preview.target.name}: {ready.length} ready, {preview.rows.filter(r=>r.status==="already").length} already scheduled, {preview.rows.filter(r=>r.status==="review").length} to review.</p>
      {!preview.rows.length&&<p className="text-sm">No active weekly slots found in the selected source term.</p>}
      {ready.length>0&&<button type="button" className={button} disabled={locked} onClick={()=>{setSelected(ready.slice(0,25).map(r=>r.sourceId));setConfirmed(false);}}>Select next {Math.min(25,ready.length)} ready slots</button>}
      <div className="grid gap-2">
        {preview.rows.slice(0,limit).map(r=><label key={r.sourceId} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm">
          <input className="mt-1" type="checkbox" disabled={locked||r.status!=="ready"||(!selected.includes(r.sourceId)&&selected.length>=25)}
            checked={selected.includes(r.sourceId)} onChange={e=>{setSelected(prev=>e.target.checked?[...prev,r.sourceId]:prev.filter(x=>x!==r.sourceId));setConfirmed(false);}}/>
          <span className="min-w-0 break-words"><strong>{r.class}{r.section?" "+r.section:""} · {r.subject}</strong><br/>{days[r.weekday]} {r.start.slice(0,5)}–{r.end.slice(0,5)} · {r.teacher} · {r.room||"Room not set"}{r.groupLabel?" · "+r.groupLabel:""}<br/>
          <span className={r.status==="review"?"text-amber-800":"text-slate-700"}>{r.reason}</span></span>
        </label>)}
      </div>
      {limit<preview.rows.length&&<button type="button" className={button} onClick={()=>setLimit(n=>n+50)}>Show more slots</button>}
      {!!selected.length&&<div className="space-y-2 rounded-lg bg-slate-50 p-3">
        <p className="text-sm font-bold">Selected {selected.length} slots to copy (maximum 25 per action)</p>
        <ul className="max-h-44 overflow-y-auto text-xs">{preview.rows.filter(r=>selected.includes(r.sourceId)).map(r=><li key={r.sourceId}>{r.class} · {r.subject} · {days[r.weekday]} {r.start.slice(0,5)}</li>)}</ul>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={locked} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed this campus, destination term and selected slots.</label>
        <button type="button" className={button} disabled={busy||!confirmed} onClick={()=>void copy()}>{pending?"Retry same copy request":"Copy selected weekly slots"}</button>
        {pending&&<button type="button" className={button} disabled={busy} onClick={()=>{clear();setNotice("Request status uncertain. Preview again to see already-saved slots before copying anything else.");}}>Check status with a fresh preview</button>}
      </div>}
    </div>}
    <p role="status" className="whitespace-pre-wrap text-sm text-slate-700">{notice}</p>
  </section>;
}
