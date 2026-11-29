"use client";
import {useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
function IdRow({label,value}:{label:string;value:string}){
 const [copied,setCopied]=useState(false);
 async function copy(){try{await navigator.clipboard.writeText(value);setCopied(true);}catch{setCopied(false);}}
 return <div className="rounded-lg border border-zinc-200 bg-white p-3">
  <p className="text-xs font-semibold">{label}</p>
  <div className="mt-2 flex flex-wrap items-center gap-2"><input aria-label={label} readOnly value={value} onFocus={event=>event.target.select()} className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2 text-xs font-mono" /><button type="button" className="min-h-11 rounded-lg border border-zinc-300 px-3 text-sm font-semibold" onClick={()=>void copy()}>{copied?"Copied":"Copy ID"}</button></div>
  <p className="sr-only" role="status">{copied?"ID copied":""}</p>
 </div>;
}

export function SchoolConnectionIds({school}:{school:string}){
 const [paired,setPaired]=useState<{id:string;name:string}|null|undefined>(undefined);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function load(){setBusy(true);setError("");try{
  const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
  if(!session)throw new Error("Sign in to retrieve school connections.");
  const response=await fetch("/api/khpos/integrations/ksi/"+encodeURIComponent(school),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
  const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||"Connection lookup failed.");
  const connection=result.workspace.integration;
  setPaired(connection.status==="active"&&connection.externalWorkspaceId?{id:connection.externalWorkspaceId,name:connection.externalWorkspaceName||"KSI school"}:null);
 }catch(cause){setError(cause instanceof Error?cause.message:"Connection lookup failed.");}finally{setBusy(false);}}
 return <details className="space-y-3 rounded-xl border border-zinc-200 bg-slate-50 p-3"><summary className="cursor-pointer font-semibold">School Connection IDs</summary>
 <p className="text-sm text-slate-600">Copy your shared KHP-OS school ID into KSI&apos;s family or staff synchronisation settings. The ID identifies the school but does not authorise sharing.</p>
 <IdRow label="Shared school ID (KHP-OS)" value={school}/>
 <button type="button" className="min-h-11 rounded-lg border border-zinc-300 px-3 text-sm font-semibold" disabled={busy} onClick={()=>void load()}>{busy?"Retrieving…":paired===undefined?"Retrieve paired KSI school ID":"Refresh paired KSI school"}</button>
 {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 {paired===null&&<p className="text-sm">No active KSI pairing. Connect the school through Learning Intelligence first.</p>}
 {paired&&<IdRow label={paired.name+" · KSI school ID"} value={paired.id}/>}
 </details>;
}
