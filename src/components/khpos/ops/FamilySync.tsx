"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import { useEffect,useRef,useState } from "react";
import { ManualSyncReceipts } from "./ManualSyncReceipts";
import { continueManualSync,manualSyncRequest,type ManualSyncRun } from "./manual-sync-client";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
type Parent = {id:string;name:string;active:boolean;campusId:string;email?:string|null;phone?:string|null};
type Remote = {id:string;name:string;email:string|null;phone:string|null;linkedParentId:string|null;links:{learnerId:string;linkedLearnerId:string|null;learnerName?:string}[]};
const field="block w-full min-w-0 rounded-lg border border-zinc-300 p-2 text-sm";
const button="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";
export function FamilySync({school,campuses,parents,onChanged}:{school:string;campuses:{id:string;name:string;canManage:boolean}[];parents:Parent[];onChanged:()=>void}) {
 const [scope,setScope]=useState("");
 const [rows,setRows]=useState<Remote[]>([]);
 const [after,setAfter]=useState<string|null>(null);
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const [checked,setChecked]=useState<string[]>([]);
 const [targets,setTargets]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [results,setResults]=useState<Record<string,string>>({});
 const [runs,setRuns]=useState<ManualSyncRun[]>([]);
 const mounted=useRef(false);const running=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 function record(run:ManualSyncRun){if(mounted.current)setRuns(old=>[run,...old.filter(x=>x.id!==run.id)].slice(0,12));}
 async function loadRuns(){if(running.current||!scope)return;running.current=true;setBusy(true);setError("");try{setRuns((await manualSyncRequest(school,scope,"family",{action:"list"})).runs);}catch(cause){setError(cause instanceof Error?cause.message:"Could not load saved runs.");}finally{running.current=false;setBusy(false);}}
 async function stopRun(run:ManualSyncRun){if(running.current)return;running.current=true;setBusy(true);setError("");try{record((await manualSyncRequest(school,scope,"family",{action:"stop",runId:run.id})).run);}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:"Could not confirm the stop. Check saved runs.");}finally{running.current=false;if(mounted.current)setBusy(false);}}
 async function complete(run:ManualSyncRun){record(run);await continueManualSync(school,scope,"family",run,(receipt,details)=>{if(!mounted.current)return;record(receipt);setResults(old=>({...old,...Object.fromEntries(details.filter(x=>x.sourceId).map(x=>[x.sourceId!,x.message||"Needs review."]))}));},()=>mounted.current);}
 async function resume(run:ManualSyncRun){if(running.current||!scope)return;running.current=true;setBusy(true);setError("");setNotice("");try{await complete(run);}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:"Reload the saved run before retrying.");}finally{running.current=false;if(mounted.current){setBusy(false);onChanged();}}}
 async function api(action:string,input:Record<string,unknown>={}){
  const {data:session}=await createBrowserSupabaseClient()!.auth.getSession();
  if(!session.session) throw new Error("Sign in to continue.");
  const response=await fetch("/api/khpos/ops/family-sync/"+school,{method:"POST",headers:{Authorization:"Bearer "+session.session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action,campus:scope,...input})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Family synchronisation failed.");
  return data;
 }
 async function run(action:string,input:Record<string,unknown>={}){
  setBusy(true);setError("");setNotice("");
  try {
   const data=await api(action,input);
   if(action==="settings")setEnabled(data.enabled);
   else {setRows(data.rows);setAfter(data.after);setChecked([]);setTargets({});setResults({});setNotice(data.rows.length?"Review the source families before importing.":"No shared parent records found.");}
  } catch(cause){setError(cause instanceof Error?cause.message:"Family synchronisation failed.");}
  finally{setBusy(false);}
 }
 async function importSelected(){
  if(running.current||!checked.length || !window.confirm("Import or link the selected parent records? This will not grant portal access."))return;
  running.current=true;setBusy(true);setError("");setNotice("");setResults({});
  try {
   const response=await manualSyncRequest(school,scope,"family",{action:"start",runId:crypto.randomUUID(),items:checked.map(parent=>({parent,target:targets[parent]||null}))});
   setChecked([]);await complete(response.run);
  } catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:"Check saved runs before trying again.");}
  finally{running.current=false;if(mounted.current){setBusy(false);onChanged();}}
 }
 return <details className="mt-3 space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
  <summary className="cursor-pointer font-bold">Synchronise with KSI</summary>
  <p className="text-sm text-zinc-600">Pair the same school, sync learners first, and approve family sharing on the source platform. Existing contact details and relationships are not overwritten. Imported family links do not grant portal access.</p>
  <label className="block text-sm font-semibold">Campus
   <select className={field} value={scope} disabled={busy} onChange={e=>{setScope(e.target.value);setEnabled(null);setRows([]);setChecked([]);setAfter(null);setResults({});setRuns([]);}}><option value="">Choose campus</option>{campuses.filter(c=>c.canManage).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </label>
  <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy||!scope} onClick={()=>void run("settings")}>Check sharing</button>
  <button type="button" className={button} disabled={busy||!scope} onClick={()=>void run("settings",{enabled:true})}>Enable sharing</button>
  <button type="button" className={button} disabled={busy||!scope} onClick={()=>void run("settings",{enabled:false})}>Disable sharing</button>
  <button type="button" className={button} disabled={busy||!scope} onClick={()=>void run("preview")}>Preview parents</button></div>
  {enabled!==null&&<p className="text-sm">Sharing: {enabled?"Enabled":"Disabled"}</p>}
  {scope&&<ManualSyncReceipts runs={runs} busy={busy} onRefresh={()=>void loadRuns()} onResume={run=>void resume(run)} onStop={run=>void stopRun(run)} />}
  {error&&<p role="alert" className="break-words text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {rows.length>0&&<><label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={rows.every(r=>checked.includes(r.id))} onChange={e=>setChecked(e.target.checked?rows.map(r=>r.id):[])} />Select all on this page</label>
   {<RecordPagination items={rows} renderItem={row=><div key={row.id} className="space-y-2 rounded-lg border border-zinc-200 p-3">
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" disabled={busy} checked={checked.includes(row.id)} onChange={e=>setChecked(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/><span className="break-words">{row.name} · {row.links.length} learners</span></label>
    <p className="break-all text-xs">{row.email||"No email"} · {row.phone||"No phone"}</p>
    <p className="break-words text-xs">{row.links.map(l=>l.learnerName||l.learnerId).join(", ")||"No active learners"}</p>
    <label className="block text-sm">Link to existing parent (optional)<select className={field} disabled={busy||Boolean(row.linkedParentId)} value={row.linkedParentId||targets[row.id]||""} onChange={e=>setTargets(old=>({...old,[row.id]:e.target.value}))}><option value="">Create or use existing sync link</option>{parents.filter(p=>p.active&&p.campusId===scope).map(p=><option key={p.id} value={p.id}>{p.name} · {p.email||p.phone||p.id.slice(0,8)}</option>)}</select></label>
    {results[row.id]&&<p className="break-words text-sm">{results[row.id]}</p>}
   </div>} />}
   <button type="button" className={button} disabled={busy||!checked.length} onClick={()=>void importSelected()}>Sync selected ({checked.length})</button>
   {after&&<button type="button" className={button} disabled={busy} onClick={()=>void run("preview",{after})}>Next page</button>}
  </>}
 </details>;
}
