"use client";
import {useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
type Source={id:string;name:string;type:string;size:number;uploadedAt:string};
export function PolicySourceFiles({organisationId,versionId,canUpload}:{organisationId:string;versionId:string;canUpload:boolean}){
 const [sources,setSources]=useState<Source[]|null>(null),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const endpoint=`/api/khpos/ops/policy-sources/${organisationId}`;
 async function token(){const t=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session?.access_token;if(!t)throw new Error("Sign in again.");return t;}
 async function run(action:"list"|"upload"|"download",source?:Source){
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   const headers={Authorization:"Bearer "+await token()};
   let response:Response;
   if(action==="upload"){
    if(!file||!canUpload)throw new Error("Choose a source document.");
    const body=new FormData();body.set("version",versionId);body.set("file",file);
    response=await fetch(endpoint,{method:"POST",headers,body});
   }else{response=await fetch(endpoint+"?version="+encodeURIComponent(versionId)+(source?"&download="+encodeURIComponent(source.id):""),{headers,cache:"no-store"});}
   if(!response.ok){const error=await response.json().catch(()=>null);throw new Error(error?.error??"Source file unavailable.");}
   if(action==="download"&&source){
    const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download=source.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }else{const result=await response.json();setSources(result.sources);if(action==="upload"){setFile(null);setMessage("Source document attached to this revision.");}}
  }catch(e){setMessage(e instanceof Error?e.message:"Source file operation failed.");}finally{setBusy(false);}
 }
 return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
  <h4 className="font-black">Source documents</h4>
  <p className="text-sm text-slate-600">PDF and Word (.docx), up to 2 MB each, five files per revision. For leadership review only. Attaching a document does not publish its contents; enter the approved policy text in the structured draft.</p>
  <button type="button" disabled={busy} onClick={()=>void run("list")} className="min-h-11 rounded-xl border px-3 text-sm font-bold">{sources?"Refresh source files":"View source files"}</button>
  {sources?.length===0&&<p className="text-sm text-slate-600">No source documents attached.</p>}
  {sources?.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span className="min-w-0 break-all">{s.name} · {Math.ceil(s.size/1024)} KB</span><button type="button" disabled={busy} onClick={()=>void run("download",s)} className="min-h-10 rounded-lg border px-3 font-bold">Download</button></div>)}
  {canUpload&&<div className="grid gap-2"><label className="text-sm font-bold">Attach existing policy document<input key={file===null?"empty":"selected"} type="file" accept=".pdf,.docx" onChange={e=>setFile(e.target.files?.[0]??null)} className="mt-1 block w-full max-w-full text-sm"/></label>{file&&<p className="break-all text-xs text-slate-600">{file.name}</p>}<button type="button" disabled={busy||!file||file.size>2097152} onClick={()=>void run("upload")} className="min-h-11 rounded-xl bg-slate-950 px-3 text-sm font-bold text-white disabled:opacity-50">Attach document</button>{file&&file.size>2097152&&<p className="text-sm text-red-800">Choose a file no larger than 2 MB.</p>}</div>}
  {message&&<p role="status" className="text-sm font-semibold">{message}</p>}
 </section>;
}
