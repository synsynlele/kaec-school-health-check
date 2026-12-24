"use client";

import {useRef,useState} from "react";
import Link from "next/link";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";

type Scope={campus:string;source:string;target:string};
type Row={sourceId:string;class:string;section:string|null;subject:string;teacher:string;status:"ready"|"already"|"review";reason:string;destinationStatus:string|null};
type Preview={source:{name:string};target:{name:string};rows:Row[];token:string};
type SchemeSource="KSI"|"SIS"|"external"|"manual";
type Batch=Scope&{action:"copy";request:string;token:string;ids:string[];schemeSource:SchemeSource;schemeReference:string;timetableReference:string;expectedWeeks:number;confirmed:true};
const button="min-h-11 rounded-lg border border-brand-600 px-3 py-2 text-sm font-bold text-brand-800 disabled:opacity-50";
const field="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
export function TeachingAssignmentRollover({school,scope}:{school:string;scope:Scope}){
 const [preview,setPreview]=useState<Preview|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [schemeSource,setSchemeSource]=useState<SchemeSource>("KSI");
 const [schemeReference,setSchemeReference]=useState("");
 const [timetableReference,setTimetableReference]=useState("");
 const [weeks,setWeeks]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [pending,setPending]=useState<Batch|null>(null);
 const [notice,setNotice]=useState("");
 const [limit,setLimit]=useState(50);
 const [busy,setBusy]=useState(false);
 const locking=useRef(false);
 const ready=preview?.rows.filter(row=>row.status==="ready")??[];
 const locked=busy||pending!==null;
 const expectedWeeks=Number(weeks);
 const valid=schemeReference.trim().length>=3&&timetableReference.trim().length>=3&&weeks!==""&&Number.isInteger(expectedWeeks)&&expectedWeeks>=1&&expectedWeeks<=24;
 async function request(body:object){
  const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
  if(!session?.access_token)throw new Error("Sign in to prepare teaching assignments.");
  const response=await fetch("/api/khpos/ops/teaching-assignment-rollover/"+school,{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error??"Teaching assignment reuse did not finish.");
  return data.result;
 }
 async function run(action:()=>Promise<void>){
  if(locking.current)return;locking.current=true;setBusy(true);setNotice("");
  try{await action();}catch(error){setNotice(error instanceof Error?error.message:"Teaching assignment reuse did not finish.");}
  finally{setBusy(false);locking.current=false;}
 }
 function clear(){setSelected([]);setConfirmed(false);setPending(null);}
 function refresh(){return run(async()=>{clear();setPreview(null);setLimit(50);setPreview(await request({action:"preview",...scope}));});}
 function copy(){return run(async()=>{
  if(!preview||!selected.length||!confirmed||!valid)return;
  const batch:Batch=pending??{action:"copy",...scope,request:crypto.randomUUID(),token:preview.token,ids:[...selected],schemeSource,schemeReference:schemeReference.trim(),timetableReference:timetableReference.trim(),expectedWeeks,confirmed:true};
  setPending(batch);
  const receipt=await request(batch);
  clear();
  setPreview(null);
  setNotice(`${receipt.created} teaching assignment drafts created. No curriculum targets, marks or attendance copied. Review again for remaining assignments.`);
 });}
 return <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4" aria-labelledby="reuse-teaching-assignments">
  <h3 id="reuse-teaching-assignments" className="font-black text-lg">Reuse teaching assignments</h3>
  <p className="text-sm text-slate-700">Carry forward the class, subject and current teacher into the selected term as drafts. Each stream still needs the new term&apos;s real scheme targets and approval before its weekly slots can be copied.</p>
  <button type="button" className={button} disabled={locked} onClick={()=>void refresh()}>{busy?"Checking…":preview?"Refresh assignment preview":"Preview teaching assignments"}</button>
  {preview&&<>
   <p className="font-semibold text-sm">{preview.source.name} → {preview.target.name}: {ready.length} ready, {preview.rows.filter(row=>row.status==="already").length} already exists, {preview.rows.filter(row=>row.status==="review").length} to review.</p>
   {!preview.rows.length&&<p className="text-sm">No previous teaching assignments in this campus.</p>}
   {!!ready.length&&<button type="button" className={button} disabled={locked} onClick={()=>{setSelected(ready.slice(0,25).map(row=>row.sourceId));setConfirmed(false);}}>Select next {Math.min(25,ready.length)} ready assignments</button>}
   <div className="space-y-2">
    {preview.rows.slice(0,limit).map(row=><label key={row.sourceId} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
     <input type="checkbox" className="mt-1" checked={selected.includes(row.sourceId)} disabled={locked||row.status!=="ready"||(!selected.includes(row.sourceId)&&selected.length>=25)} onChange={event=>{setSelected(previous=>event.target.checked?[...previous,row.sourceId]:previous.filter(id=>id!==row.sourceId));setConfirmed(false);}}/>
     <span className="min-w-0 break-words"><strong>{row.class}{row.section?" "+row.section:""} · {row.subject}</strong><br/>{row.teacher}<br/><span className={row.status==="review"?"text-amber-800":"text-slate-700"}>{row.reason}{row.destinationStatus?" ("+row.destinationStatus+")":""}</span></span>
    </label>)}
   </div>
   {limit<preview.rows.length&&<button type="button" className={button} onClick={()=>setLimit(n=>n+50)}>Show more assignments</button>}
   {!!selected.length&&<div className="space-y-3 rounded-xl border border-slate-300 bg-white p-3">
    <p className="font-bold text-sm">{selected.length} selected · Maximum 25 per batch</p>
    <p className="text-sm text-slate-700">Use the actual approved new-term scheme collection for these assignments. If different subjects use different references, select and save them in separate batches. Nothing is approved automatically.</p>
    <label className="block text-sm font-semibold">Scheme source<select className={field} value={schemeSource} disabled={locked} onChange={e=>{setSchemeSource(e.target.value as SchemeSource);setConfirmed(false);}}><option value="KSI">KSI</option><option value="SIS">School management system</option><option value="external">External scheme</option><option value="manual">Manual approved scheme</option></select></label>
    <label className="block text-sm font-semibold">New-term scheme reference<input className={field} value={schemeReference} maxLength={1000} disabled={locked} onChange={e=>{setSchemeReference(e.target.value);setConfirmed(false);}} placeholder="Actual approved scheme collection or document reference"/></label>
    <label className="block text-sm font-semibold">New-term timetable reference<input className={field} value={timetableReference} maxLength={1000} disabled={locked} onChange={e=>{setTimetableReference(e.target.value);setConfirmed(false);}} placeholder="Actual timetable planning reference"/></label>
    <label className="block text-sm font-semibold">Expected teaching weeks<input type="number" min={1} max={24} className={field} value={weeks} disabled={locked} onChange={e=>{setWeeks(e.target.value);setConfirmed(false);}}/></label>
    <div className="max-h-40 overflow-auto text-xs rounded-lg bg-slate-50 p-2" aria-label="Selected teaching assignments">{preview.rows.filter(row=>selected.includes(row.sourceId)).map(row=><p key={row.sourceId}>{row.class} · {row.subject} · {row.teacher}</p>)}</div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} disabled={locked||!valid} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed the selected teachers, classes, subjects and new-term references. Create drafts only.</label>
    <button type="button" className={button} disabled={busy||!confirmed||!valid} onClick={()=>void copy()}>{pending?"Retry same reviewed batch":"Create selected assignment drafts"}</button>
    {pending&&<button type="button" className={button} disabled={busy} onClick={()=>void refresh()}>Check status with a fresh preview</button>}
   </div>}
  </>}
  <p role="status" className="text-sm whitespace-pre-wrap">{notice}</p>
  <Link href={"/khpos/"+school+"/academic-delivery"} className="inline-block text-sm font-bold text-brand-700 underline">Open Teaching Plans to review targets and approve assignments</Link>
 </section>;
}
