"use client";
import {useRef,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Scope={campus:string;source:string;target:string};
type Review={sourceId:string;class:string;section:string|null;subject:string;teacher:string;reason:string;status:string;weekday?:number;start?:string};
type Preview={source:{name:string};target:{name:string};sourceSlots:number;ready:number;prepared:number;review:number;token:string;rows:Review[]};
type Receipt={createdAssignments:number;preparedAssignments:number;copiedSlots:number;readyOrExistingSlots:number;reviewAssignments:Review[];reviewSlots:Review[]};
type Pending=Scope&{action:"prepare";request:string;token:string;confirmed:true};
const button="inline-flex min-h-11 items-center rounded-xl bg-brand-700 px-4 py-2 font-bold text-white text-sm disabled:opacity-50";
const days=["","Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
function ReviewItems({items}:{items:Review[]}){
 return <ul className="mt-2 space-y-1 text-sm">{items.map(item=><li key={item.sourceId} className="rounded-md border border-amber-200 bg-white p-2 break-words"><strong>{item.class}{item.section?" "+item.section:""} · {item.subject}</strong>{item.weekday?" · "+days[item.weekday]+" "+item.start?.slice(0,5):""}<span className="block text-slate-600">{item.reason}</span></li>)}</ul>;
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
 function review(){return run(async()=>{setPending(null);setPreview(null);setResult(null);setPreview(await request({action:"preview",...scope}));});}
 function prepare(){return run(async()=>{
  if(!preview)return;
  const payload=pending??{...scope,action:"prepare",request:crypto.randomUUID(),token:preview.token,confirmed:true};
  setPending(payload);const receipt=await request(payload);setResult(receipt);setPreview(null);setPending(null);onPrepared?.();
 });}
 return <section className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/30 p-3 sm:p-4" aria-label="Prepare next term">
  {!preview&&!result&&<><p className="text-sm text-slate-700">Keep unchanged teaching assignments and weekly lessons. New-term schemes, grades, attendance and finance remain separate.</p><button type="button" className={button} onClick={()=>void review()} disabled={busy}>{busy?"Checking…":"Prepare next term"}</button></>}
  {preview&&<>
   <h3 className="font-bold text-slate-900">{preview.source.name} → {preview.target.name}</h3>
   <p className="text-sm"><strong>{preview.ready}</strong> assignments ready, <strong>{preview.prepared}</strong> prepared already; <strong>{preview.sourceSlots}</strong> prior weekly slots to check.</p>
   {preview.review>0&&<details className="rounded-lg border border-amber-200 p-2"><summary className="cursor-pointer text-sm font-bold text-amber-900">{preview.review} assignments need review (will not be guessed)</summary><ReviewItems items={preview.rows.filter(row=>row.status==="review")}/></details>}
   <p className="text-sm text-slate-700">Reuse the unchanged school setup with one action. Any timetable conflicts are held for review. No curriculum is approved, no term is activated, and nothing is published.</p>
   <button type="button" className={button} onClick={()=>void prepare()} disabled={busy}>{busy?"Preparing…":pending?"Retry same setup":"Reuse unchanged setup"}</button>
   {pending&&<button type="button" className="ml-2 min-h-11 text-sm font-bold text-brand-800 underline" onClick={()=>void review()} disabled={busy}>Refresh status</button>}
  </>}
  {result&&<>
   <h3 className="font-black text-emerald-900">Term setup prepared</h3>
   <p className="text-sm">{result.readyOrExistingSlots} weekly slots ready in this term. {result.copiedSlots} newly reused. {result.preparedAssignments} assignments prepared ({result.createdAssignments} new). No term activation or publication.</p>
   {result.reviewAssignments.length>0&&<details className="rounded-lg border border-amber-200 p-2"><summary className="cursor-pointer text-sm font-bold text-amber-900">{result.reviewAssignments.length} assignment exceptions</summary><ReviewItems items={result.reviewAssignments}/></details>}
   {result.reviewSlots.length>0&&<details className="rounded-lg border border-amber-200 p-2"><summary className="cursor-pointer text-sm font-bold text-amber-900">{result.reviewSlots.length} weekly slot exceptions</summary><ReviewItems items={result.reviewSlots}/></details>}
   <p className="text-sm text-slate-700">The school can prepare its timetable now; curriculum approval remains a separate task for real new-term schemes.</p>
   <button type="button" className="min-h-11 font-bold text-brand-800 underline text-sm" disabled={busy} onClick={()=>void review()}>Check next-term setup again</button>
  </>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </section>;
}
