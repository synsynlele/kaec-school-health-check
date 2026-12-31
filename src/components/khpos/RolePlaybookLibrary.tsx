"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { useCallback,useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { BookOpen,CheckCircle2,Download,FileText } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { HqReferenceCard } from "./HqReferenceCard";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

type Entry={id:string;code:string;title:string;version:string;status:"published"|"superseded";review_status:"reference_draft"|"approved";pdf_name:string;word_name:string;published_at:string;acknowledgedAt:string|null};
const roles=[["NETWORK_GUARDIAN","Network Guardian"],["SCHOOL_GUARDIAN","School Guardian"],["ACADEMIC_INSPECTOR","Academic Inspector"],["SKILL_INSPECTOR","Skill Inspector"],["SECTIONAL_PROMOTER","Sectional Promoter"],["TEACHER","Guide (Teacher)"]];
const button="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 disabled:opacity-50";
const primary="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const input="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
export function RolePlaybookLibrary({scope,compact=false}:{scope:string;compact?:boolean}){
 const client=useMemo(()=>createBrowserSupabaseClient(),[]);
 const [entries,setEntries]=useState<Entry[]>([]),[canManage,setCanManage]=useState(false);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState("");
 const [open,setOpen]=useState(""),[reading,setReading]=useState(""),[showHistory,setShowHistory]=useState(false),[showPublish,setShowPublish]=useState(false);
 const base="/api/khpos/role-playbooks/"+scope;
 const call=useCallback(async(url="",init?:RequestInit)=>{
  const token=(await client?.auth.getSession())?.data.session?.access_token;
  if(!token)throw new Error("Sign in to continue.");
  const response=await fetch(base+url,{...init,headers:{...init?.headers,Authorization:"Bearer "+token},cache:"no-store"});
  if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error??"Playbook request failed.");}
  return response;
 },[base,client]);
 const load=useCallback(async()=>{
  const r=await call(),data=await r.json();
  setEntries(data.playbooks??[]);setCanManage(Boolean(data.canManage));
 },[call]);
 useEffect(()=>{let mounted=true;const timer=window.setTimeout(()=>{void load().catch(e=>{if(mounted)setError(e.message);}).finally(()=>{if(mounted)setLoading(false);});},0);return()=>{mounted=false;window.clearTimeout(timer);};},[load]);
 async function read(entry:Entry){
  if(open===entry.id){setOpen("");setReading("");return;}
  setBusy(entry.id);setError("");setReading("");setOpen("");
  try{const r=await call("?id="+entry.id),data=await r.json();setReading(data.playbook.reading_text??"");setOpen(entry.id);}
  catch(e){setError(e instanceof Error?e.message:"Reading unavailable.");}finally{setBusy("");}
 }
 async function download(entry:Entry,format:"pdf"|"docx"){
  setBusy(entry.id);setError("");
  try{const r=await call("?id="+entry.id+"&format="+format),url=URL.createObjectURL(await r.blob()),a=document.createElement("a");a.href=url;a.download=format==="pdf"?entry.pdf_name:entry.word_name;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  catch(e){setError(e instanceof Error?e.message:"Download unavailable.");}finally{setBusy("");}
 }
 async function acknowledge(entry:Entry){
  setBusy(entry.id);setError("");setNotice("");
  try{await call("",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"acknowledge",id:entry.id})});await load();setNotice("Reading acknowledgement recorded. This does not certify role competence.");}
  catch(e){setError(e instanceof Error?e.message:"Acknowledgement unavailable.");}finally{setBusy("");}
 }
 async function publish(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget,body=new FormData(form);
  if(!window.confirm("Publish this edition? The current version will be preserved as superseded."))return;
  setBusy("publish");setError("");setNotice("");
  try{await call("",{method:"POST",body});await load();form.reset();setShowPublish(false);setNotice("New edition published. Previous editions are retained.");}
  catch(e){setError(e instanceof Error?e.message:"Publication unavailable.");}finally{setBusy("");}
 }
 const current=entries.filter(e=>showHistory||e.status==="published").sort((a,b)=>roles.findIndex(x=>x[0]===a.code)-roles.findIndex(x=>x[0]===b.code)||b.published_at.localeCompare(a.published_at));
 return <section className={compact?"space-y-4":"mx-auto max-w-6xl space-y-5 p-4 sm:p-6"}>
  {!compact&&<header className="rounded-2xl bg-emerald-950 p-6 text-white"><h1 className="text-2xl font-black">Role playbooks</h1><p className="mt-2 max-w-3xl text-sm text-emerald-100">ẸMMANIFEST operating guidance for authorised leaders and Guides. Read your role, practise it, and record your acknowledgement.</p>{scope==="hq"&&<Link href="/khpos/hq/networks" className="mt-3 inline-block text-sm font-bold underline">Network Governance</Link>}</header>}
  {compact&&<div><h2 className="text-xl font-black text-slate-950">Role playbooks</h2><p className="mt-1 text-sm text-slate-600">Practical role guidance, separate from the orientation framework, approved policies and processes.</p></div>}
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} <button className="font-bold underline" disabled={!!busy} onClick={()=>{setError("");setLoading(true);void load().catch(e=>setError(e.message)).finally(()=>setLoading(false));}}>Retry</button></p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {loading?<LoadingScreen/>:<>
   {canManage&&<div className="flex flex-wrap gap-2">
    <button type="button" className={primary} onClick={()=>setShowPublish(v=>!v)}>{showPublish?"Close publisher":"Publish new edition"}</button>
    <button type="button" className={button} onClick={()=>setShowHistory(v=>!v)}>{showHistory?"Current editions":"Version history"}</button>
   </div>}
   {canManage&&showPublish&&<form className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4" onSubmit={publish}>
    <h3 className="font-bold">Publish controlled edition</h3><p className="text-sm text-slate-600">Requires Vision Custodian MFA. A reference draft is not an approved policy, appointment, or certification.</p>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Role<select className={input} name="code" required>{roles.map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
    <label className="text-sm font-semibold">Title<input className={input} name="title" maxLength={180} required/></label>
    <label className="text-sm font-semibold">Version<input className={input} name="version" placeholder="1.1" pattern="[0-9]{1,4}[.][0-9]{1,4}([.][0-9]{1,4})?" required/></label>
    <label className="text-sm font-semibold">Review status<select name="review" className={input}><option value="reference_draft">Reference draft</option><option value="approved">Approved by Vision Custodian</option></select></label>
    <label className="text-sm font-semibold">PDF<input name="pdf" type="file" accept=".pdf,application/pdf" className={input} required/></label>
    <label className="text-sm font-semibold">Word<input name="word" type="file" accept=".docx" className={input} required/></label></div>
    <label className="block text-sm font-semibold">Online reading text<textarea className={input} name="reading" rows={8} maxLength={100000} required/></label>
    <button type="submit" className={primary} disabled={!!busy}>{busy==="publish"?"Publishing…":"Publish edition"}</button>
   </form>}
   {!current.length&&!error&&<div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">No role playbooks are assigned to your current school or appointment. Contact your authorised leader if a resource is missing.</div>}
   <div className="grid gap-3">{<RecordPagination items={current} renderItem={entry=><HqReferenceCard key={entry.id} collapsed={scope==="hq"} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" heading={
    <div className="flex items-start gap-3"><BookOpen className="mt-1 size-6 shrink-0 text-emerald-800"/><div className="min-w-0 flex-1"><h3 className="text-lg font-bold text-slate-950">{entry.title}</h3>
    <p className="mt-1 text-sm text-slate-600">v{entry.version} · {entry.status==="superseded"?"Superseded":entry.review_status==="reference_draft"?"Reference draft — governance review pending":"Approved role guidance"}</p>
    {entry.acknowledgedAt&&<p className="mt-1 flex items-center gap-1 text-sm font-semibold text-emerald-800"><CheckCircle2 className="size-4"/> Reading acknowledged</p>}</div></div>
    }>
    <div className="mt-4 flex flex-wrap gap-2"><button className={primary} disabled={!!busy} onClick={()=>void read(entry)}><FileText className="size-4"/>{open===entry.id?"Close reading":busy===entry.id?"Loading…":"Read online"}</button>
    <button className={button} disabled={!!busy} onClick={()=>void download(entry,"pdf")}><Download className="size-4"/>PDF</button>
    <button className={button} disabled={!!busy} onClick={()=>void download(entry,"docx")}><Download className="size-4"/>Word</button></div>
    {open===entry.id&&<div className="mt-4 border-t border-slate-200 pt-4"><div className="max-h-[70vh] overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">{reading}</div>
     {!entry.acknowledgedAt&&entry.status==="published"&&<button type="button" className={primary+" mt-4"} disabled={!!busy} onClick={()=>void acknowledge(entry)}>I have read this version</button>}
    </div>}
   </HqReferenceCard>} />}</div>
  </>}
 </section>;
}
