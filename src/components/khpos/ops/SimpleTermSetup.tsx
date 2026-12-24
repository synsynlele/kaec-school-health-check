"use client";
import {useRef,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Scope={campus:string;source:string;target:string};
type Review={sourceId:string;class:string|null;section:string|null;subject:string|null;oldClass:string;oldSection:string|null;oldSubject:string;teacher:string;reason:string;status:string;weekday?:number;start?:string;parallelVerified?:boolean;groupLabel?:string};
type Preview={source:{name:string};target:{name:string};sourceSlots:number;ready:number;already:number;review:number;token:string;rows:Review[]};
type Receipt=Preview&{createdAssignments:number;copiedSlots:number};
type Pending=Scope&{action:"coverage_prepare";request:string;token:string;confirmed:true};
const button="inline-flex min-h-11 items-center rounded-xl bg-brand-700 px-4 py-2 font-bold text-white text-sm disabled:opacity-50";
const days=["","Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
function ReviewItems({items}:{items:Review[]}){
 return <ul className="mt-2 space-y-1 text-sm">{items.map(item=><li key={item.sourceId} className="rounded-md border border-amber-200 bg-white p-2 break-words"><strong>{item.class??item.oldClass}{item.section?" "+item.section:""} · {item.subject??item.oldSubject}</strong>{item.weekday?" · "+days[item.weekday]+" "+item.start?.slice(0,5):""}<span className="block text-slate-600">{item.teacher} · {item.reason}{item.parallelVerified?" · Previously verified "+(item.groupLabel??"parallel group"):""}</span>{(item.class!==item.oldClass||item.section!==item.oldSection||item.subject!==item.oldSubject)&&item.class&&item.subject&&<span className="block text-slate-600">Previous label: {item.oldClass} {item.oldSection} · {item.oldSubject}</span>}</li>)}</ul>;
}
export function SimpleTermSetup({school,scope,onPrepared}:{school:string;scope:Scope;onPrepared?:()=>void}){
 const [preview,setPreview]=useState<Preview|null>(null);
 const [result,setResult]=useState<Receipt|null>(null);
 const [pending,setPending]=useState<Pending|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const locking=useRef(false);
 async function request(body:object){
  const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
  if(!session?.access_token)throw new Error("Sign in to prepare the next term.");
  const response=await fetch("/api/khpos/ops/simple-term-setup/"+school,{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error??"The setup request did not finish.");
  return data.result;
 }
 async function run(action:()=>Promise<void>){
  if(locking.current)return;locking.current=true;setBusy(true);setError("");
  try{await action();}catch(err){setError(err instanceof Error?err.message:"The setup request did not finish.");}
  finally{locking.current=false;setBusy(false);}
 }
 function review(){return run(async()=>{setPending(null);setPreview(null);setResult(null);setPreview(await request({action:"coverage_preview",...scope}));});}
 function prepare(){return run(async()=>{
  if(!preview)return;
  const payload=pending??{...scope,action:"coverage_prepare",request:crypto.randomUUID(),token:preview.token,confirmed:true};
  setPending(payload);const receipt=await request(payload);setResult(receipt);setPreview(null);setPending(null);onPrepared?.();
 });}
 return <section className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/30 p-3 sm:p-4" aria-label="Prepare next term">
  {!preview&&!result&&<><p className="text-sm text-slate-700">Reuse the previous weekly timetable, including verified departmental and combined classes. New-term schemes, grades, attendance and finance remain separate.</p><button type="button" className={button} onClick={()=>void review()} disabled={busy}>{busy?"Checking…":"Check timetable coverage"}</button></>}
  {preview&&<>
   <h3 className="font-bold text-slate-900">{preview.source.name} → {preview.target.name}</h3>
   <p className="text-sm"><strong>{preview.already}</strong> of <strong>{preview.sourceSlots}</strong> previous periods already scheduled; <strong>{preview.ready}</strong> ready to restore.</p>
   {preview.review>0&&<details className="rounded-lg border border-amber-200 p-2"><summary className="cursor-pointer text-sm font-bold text-amber-900">{preview.review} periods need review (will not be guessed)</summary><ReviewItems items={preview.rows.filter(row=>row.status==="review")}/></details>}
   <p className="text-sm text-slate-700">By choosing Reuse unchanged setup, you confirm the same teachers, class groups and previously verified parallel arrangements remain correct. Obvious catalogue label differences are shown below. No results, curriculum approval or old timetable records will change.</p>
   <details className="rounded-lg border border-brand-200 p-2"><summary className="cursor-pointer text-sm font-bold text-brand-900">Review {preview.ready} periods to restore</summary><ReviewItems items={preview.rows.filter(row=>row.status==="ready")}/></details>
   <button type="button" className={button} onClick={()=>void prepare()} disabled={busy||preview.ready===0}>{busy?"Preparing…":pending?"Retry same setup":"Reuse unchanged setup"}</button>
   {pending&&<button type="button" className="ml-2 min-h-11 text-sm font-bold text-brand-800 underline" onClick={()=>void review()} disabled={busy}>Refresh status</button>}
  </>}
  {result&&<>
   <h3 className="font-black text-emerald-900">Term setup prepared</h3>
   <p className="text-sm">{result.already} of {result.sourceSlots} previous periods now scheduled. {result.copiedSlots} restored. {result.createdAssignments} operational assignments created. No term activation or publication.</p>
   {result.review>0&&<details className="rounded-lg border border-amber-200 p-2"><summary className="cursor-pointer text-sm font-bold text-amber-900">{result.review} period exceptions</summary><ReviewItems items={result.rows.filter(row=>row.status==="review")}/></details>}
   <p className="text-sm text-slate-700">The school can prepare its timetable now; curriculum approval remains a separate task for real new-term schemes.</p>
   <button type="button" className="min-h-11 font-bold text-brand-800 underline text-sm" disabled={busy} onClick={()=>void review()}>Check next-term setup again</button>
  </>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </section>;
}
