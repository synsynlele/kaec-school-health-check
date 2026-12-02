"use client";
import {useEffect,useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import type {KhposOpsPolicy} from "@/lib/khpos/ops/library";

type Mode="hidden"|"read"|"acknowledge";
export type Publication={versionId:string;parents:Mode;learners:Mode;parentAcknowledged:number;learnerAcknowledged:number;changedAt:string};
const options=[["hidden","Not shared"],["read","Read only"],["acknowledge","Read and acknowledge"]] as const;
export function FamilyPolicyPublication({organisationId,policy,onSaved}:{organisationId:string;policy:KhposOpsPolicy;onSaved?:(publications:Publication[])=>void}){
 const version=policy.activeVersion;
 const [saved,setSaved]=useState<Publication|null>(null);
 const [parents,setParents]=useState<Mode>("hidden");
 const [learners,setLearners]=useState<Mode>("hidden");
 const [canPublish,setCanPublish]=useState(false);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const versionId=version?.id;
 useEffect(()=>{
  let active=true;
  void(async()=>{try{
   const db=createBrowserSupabaseClient(),token=(await db?.auth.getSession())?.data.session?.access_token;
   if(!token)throw new Error();
   const response=await fetch(`/api/khpos/ops/family-policies/${organisationId}`,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(!response.ok)throw new Error();
   const data=await response.json() as {canPublish:boolean;publications:Publication[]};
   if(active){
    const current=data.publications.find(item=>item.versionId===versionId)??null;
    setSaved(current);setParents(current?.parents??"hidden");setLearners(current?.learners??"hidden");setCanPublish(data.canPublish);setReady(true);
   }
  }catch{if(active)setMessage("Family publication is temporarily unavailable.");}})();
  return()=>{active=false;};
 },[organisationId,versionId]);
 if(!version)return null;
 async function save(){
  if(!versionId||!confirmed||!canPublish||busy)return;
  setBusy(true);setMessage("");
  try{
   const db=createBrowserSupabaseClient(),token=(await db?.auth.getSession())?.data.session?.access_token;
   if(!token)throw new Error();
   const response=await fetch(`/api/khpos/ops/family-policies/${organisationId}`,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({versionId,parents,learners})});
   const data=await response.json();
   if(!response.ok)throw new Error(data?.error??"Publication could not be saved.");
   setSaved(data.publications.find((item:Publication)=>item.versionId===versionId)??null);
   onSaved?.(data.publications);
   setConfirmed(false);setMessage("Family publication settings saved.");
  }catch(e){setMessage(e instanceof Error?e.message:"Publication could not be saved.");}finally{setBusy(false);}
 }
 return <section className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50 p-4">
  <h4 className="font-black text-slate-950">Share approved policy with families on KSI</h4>
  <p className="text-sm text-slate-700">Version {version.version} only. Sharing is off by default; a replacement version needs a new publication decision. Internal responsibilities, escalation and evidence sections stay in KHP-OS.</p>
  <details className="rounded-xl border bg-white p-3 text-sm">
   <summary className="cursor-pointer font-bold">Preview exactly what families will see</summary>
   <div className="mt-3 space-y-3 break-words">
    <h5 className="font-bold">{policy.name}</h5>
    <p><b>Purpose:</b> {version.purpose}</p><p><b>Scope:</b> {version.scope}</p>
    {([["Principles",version.principles],["Policy statements",version.policyStatements],["Rules",version.rules],["Exceptions",version.exceptions]] as const).map(([label,items])=>items.length>0&&<div key={label}><b>{label}</b><ul className="list-disc pl-5">{items.map((item,i)=><li key={i}>{item}</li>)}</ul></div>)}
   </div>
  </details>
  {ready&&<><div className="grid gap-3 sm:grid-cols-2">
   <label className="text-sm font-bold">Parents<select value={parents} disabled={!canPublish||busy} onChange={e=>{setParents(e.target.value as Mode);setConfirmed(false);}} className="mt-1 w-full rounded-xl border bg-white p-3">{options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label className="text-sm font-bold">Learners<select value={learners} disabled={!canPublish||busy} onChange={e=>{setLearners(e.target.value as Mode);setConfirmed(false);}} className="mt-1 w-full rounded-xl border bg-white p-3">{options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
  </div>
  {saved&&<p className="text-sm text-slate-700">Recorded acknowledgements for this version: {saved.parentAcknowledged} parent account(s), {saved.learnerAcknowledged} learner account(s).</p>}
  {canPublish?<><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-1"/>I have reviewed the family preview and confirm the selected audience settings. The shared text must not contain confidential records or personal information.</label>
  <button type="button" disabled={!confirmed||busy} onClick={()=>void save()} className="min-h-11 rounded-xl bg-slate-950 px-4 text-sm font-bold text-white disabled:opacity-50">{busy?"Saving…":"Save family publication"}</button></>:<p className="text-sm">Only the School Custodian can change family publication.</p>}</>}
  {message&&<p role="status" className="text-sm font-semibold">{message}</p>}
 </section>;
}
