"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";

import { useEffect, useRef, useState } from "react";
import { ManualSyncReceipts } from "@/components/khpos/ops/ManualSyncReceipts";
import { continueManualSync, manualSyncRequest, type ManualSyncRun } from "@/components/khpos/ops/manual-sync-client";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Expand, Field, FinanceForm, secondary, str, type Row } from "./FinanceControls";

type SourceClass = { id: string; name: string; session: string | null };
type Result = { admission: string | null; name?: string; result: "synced" | "review"; message?: string };

type Props={school:string;campus:string;classes:Row[];terms:Row[];term:string;refresh:()=>void};
export function KsiRosterImport(props:Props) {return <ScopedRosterImport key={props.school+":"+props.campus} {...props}/>;}
function ScopedRosterImport({school,campus,classes,terms,term,refresh}:Props) {
  const [sharing,setSharing]=useState<boolean>();
  const [sources,setSources]=useState<SourceClass[]>();
  const [results,setResults]=useState<Result[]>([]);
  const [runs,setRuns]=useState<ManualSyncRun[]>([]);
  const mounted=useRef(false);
  const running=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  function record(run:ManualSyncRun){if(mounted.current)setRuns(old=>[run,...old.filter(x=>x.id!==run.id)].slice(0,12));}
  async function loadRuns(){if(running.current)return;running.current=true;setBusy(true);setError("");try{setRuns((await manualSyncRequest(school,campus,"roster",{action:"list"})).runs);}catch(cause){setError(cause instanceof Error?cause.message:"Could not load saved runs.");}finally{running.current=false;setBusy(false);}}
 async function stopRun(run:ManualSyncRun){if(running.current)return;running.current=true;setBusy(true);setError("");try{record((await manualSyncRequest(school,campus,"roster",{action:"stop",runId:run.id})).run);}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:"Could not confirm the stop. Check saved runs.");}finally{running.current=false;if(mounted.current)setBusy(false);}}
  async function complete(run:ManualSyncRun){
    record(run);
    await continueManualSync(school,campus,"roster",run,(receipt,details)=>{if(!mounted.current)return;record(receipt);setResults(old=>[...old,...details.filter(x=>x.result==="review").map(x=>({...x,admission:x.admission??null}))].slice(0,100));},()=>mounted.current);
  }
  async function resume(run:ManualSyncRun){if(running.current)return;running.current=true;setBusy(true);setError("");setResults([]);try{await complete(run);}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:"Reload the saved run before retrying.");}finally{running.current=false;if(mounted.current){setBusy(false);refresh();}}}
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function request(input:object) {
    const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
    if(!session) throw new Error("Sign in to sync learners.");
    const response=await fetch("/api/khpos/ops/learner-roster/"+school,{
      method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
      body:JSON.stringify({campus,...input}),
    });
    const body=await response.json();
    if(!response.ok) throw new Error(body.error ?? "Could not connect to KSI.");
    return body;
  }

  async function load() {
    if(busy) return;
    setBusy(true);
    setError("");
    try {setSources((await request({action:"classes"})).classes);}
    catch(cause) {setError(cause instanceof Error ? cause.message : "Could not load classes.");}
    finally {setBusy(false);}
  }

  async function changeSharing() {
    if(busy) return;
    setBusy(true);
    setError("");
    try {
      const result=await request({action:"share",enabled:sharing===undefined?undefined:!sharing});
      setSharing(result.enabled);
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : "Could not manage sharing.");
    } finally {
      setBusy(false);
    }
  }

  return <Expand title="KSI learner roster">
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-slate-700">If KSI is your registration source, choose a class from your paired school and match it to a KHP-OS campus class and term. The sync uses admission numbers and flags conflicts for review.</p>
      <button type="button" className={secondary} disabled={busy} onClick={()=>void changeSharing()}>
        {busy?"Please wait…":sharing===undefined?"Check sharing with KSI":sharing?"Stop sharing this campus":"Share this campus with KSI"}
      </button>
      {sharing && <p className="break-all text-sm">KHP-OS school ID for KSI <code>{school}</code></p>}
      {sharing!==undefined && <p role="status" className="text-sm font-semibold">Campus sharing is {sharing?"on":"off"}.</p>}
      {!sources && <button type="button" className={secondary} disabled={busy} onClick={()=>void load()}>{busy?"Connecting…":"Load classes from KSI"}</button>}
      {sources && <FinanceForm disabled={busy || !sources.length || !classes.length || !terms.length}
        submitLabel={busy?"Working…":"Sync now"} onSubmit={async row=>{
          if(busy) return;
          const source=sources.find(item=>item.id===row.sourceClass);
          const destination=terms.find(item=>item.id===row.term);
          const sessionKey=(value:string)=>value.replace(/^(\d{4})[/\s-]+(?:\d{2})?(\d{2})$/,"$1/$2");
          if(!source?.session || sessionKey(source.session)!==sessionKey(str(destination?.session))) {
            throw new Error("Choose a KHP-OS term in the same academic session as the KSI class.");
          }
          if(running.current)return;
          running.current=true;setBusy(true);setError("");setResults([]);
          try {
            const response=await manualSyncRequest(school,campus,"roster",{action:"start",runId:crypto.randomUUID(),sourceClass:row.sourceClass,classId:row.classId,term:row.term});
            await complete(response.run);
          } catch(cause) {
            if(mounted.current)setError(cause instanceof Error?cause.message:"Check the saved run before retrying.");
          } finally {
            running.current=false;if(mounted.current){setBusy(false);refresh();}
          }
        }}>
        <Field label="KSI class" name="sourceClass" choices={sources.map(item=>[item.id,[item.name,item.session].filter(Boolean).join(" · ")])} />
        <Field label="KHP-OS class and arm" name="classId" choices={classes.map(item=>[str(item.id),[str(item.name),str(item.arm)].filter(Boolean).join(" · ")])} />
        <Field label="KHP-OS term" name="term" value={term} choices={terms.map(item=>[str(item.id),str(item.session)+" · "+str(item.name)])} />
      </FinanceForm>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      <ManualSyncReceipts runs={runs} busy={busy} onRefresh={()=>void loadRuns()} onResume={run=>void resume(run)} onStop={run=>void stopRun(run)} describe={run=>{const target=classes.find(c=>str(c.id)===run.classId),dest=terms.find(t=>str(t.id)===run.termId),source=sources?.find(c=>c.id===run.sourceClassId);return [source?.name?`KSI ${source.name}`:"Saved KSI class",target?[str(target.name),str(target.arm)].filter(Boolean).join(" · "):"Saved campus class",dest?[str(dest.session),str(dest.name)].join(" · "):"Saved term"].join(" → ");}} />
      {!!results.length && <ul className="max-h-64 space-y-2 overflow-auto">
        {<RecordPagination items={results} label="Import results" list="list" renderItem={(item,index)=><li key={index} className="break-words rounded-lg border bg-white p-2 text-sm">
          <strong>{[item.name,item.admission].filter(Boolean).join(" · ") || "Learner record"}</strong> {item.message}
        </li>} />}
      </ul>}
    </div>
  </Expand>;
}
