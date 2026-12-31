"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import {useState} from "react";
import {createBrowserSupabaseClient} from "@/lib/supabase/client";
import type {FamilyDirectory} from "@/lib/khpos/ops/parents";
type Recipient={id:string;name:string;email:string|null;phone:string|null};
type Message={id:string;kind:string;title:string;body:string;audience:string;meetingAt:string|null;published:boolean;createdAt:string;recipients:Recipient[]};
const field="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 p-2 text-sm";
const btn="min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50";
const blank=()=>({kind:"announcement",audience:"campus",title:"",body:"",classLabel:"",learnerId:"",parentId:"",meetingAt:""});
export function FamilyCommunications({school,directory}:{school:string;directory:FamilyDirectory}){
 const [campus,setCampus]=useState(""),[form,setForm]=useState(blank),[messages,setMessages]=useState<Message[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const learners=directory.learners.filter(l=>l.campusId===campus),parents=directory.parents.filter(p=>p.campusId===campus&&p.active);
 async function run(mode:string,input:Record<string,unknown>={}){
 setBusy(true);setError("");try{
 const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;if(!session)throw new Error("Sign in again.");
 const response=await fetch("/api/khpos/ops/family-directory/"+school,{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action:"messages",campus,mode,input})});
 const data=await response.json();if(!response.ok)throw new Error(data.error);setMessages(data.messages);if(mode==="publish")setForm(blank());
 }catch(cause){setError(cause instanceof Error?cause.message:"Communication action failed.");}finally{setBusy(false);}
 }
 const set=(key:keyof ReturnType<typeof blank>,value:string)=>setForm(old=>({...old,[key]:value}));
 return <section className="khpos-interface-card space-y-3 p-4"><h2 className="text-lg font-bold">Parent communications & meetings</h2><p className="text-sm">Publish announcements or schedule individual meetings using the registered family directory. Contact recipients individually using their recorded details; publishing does not send SMS or email.</p>
 <label className="block text-sm font-semibold">Campus<select className={field} disabled={busy} value={campus} onChange={e=>{setCampus(e.target.value);setForm(blank());setMessages([]);}}><option value="">Choose campus</option>{directory.campuses.filter(c=>c.canManage).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <button type="button" className={btn} disabled={!campus||busy} onClick={()=>void run("list")}>Load communications</button>
 {error&&<p role="alert" className="text-sm text-rose-800">{error}</p>}
 {campus&&<form className="grid gap-3 rounded-lg border p-3" onSubmit={e=>{e.preventDefault();if(window.confirm("Publish this communication to the selected family audience?"))void run("publish",{...form,meetingAt:form.meetingAt?new Date(form.meetingAt+"+01:00").toISOString():""});}}>
 <label className="text-sm font-semibold">Type<select className={field} value={form.kind} onChange={e=>setForm(old=>({...old,kind:e.target.value,audience:e.target.value==="meeting"?"parent":"campus"}))}><option value="announcement">Announcement</option><option value="meeting">Parent meeting</option></select></label>
 <label className="text-sm font-semibold">Audience<select className={field} value={form.audience} disabled={form.kind==="meeting"} onChange={e=>set("audience",e.target.value)}><option value="campus">All campus families</option><option value="class">Class</option><option value="learner">Learner’s family</option><option value="parent">Individual parent</option></select></label>
 {form.audience==="class"&&<label className="text-sm font-semibold">Class<select className={field} required value={form.classLabel} onChange={e=>set("classLabel",e.target.value)}><option value="">Choose class</option>{[...new Set(learners.map(l=>l.classLabel))].map(c=><option key={c} value={c}>{c}</option>)}</select></label>}
 {form.audience==="learner"&&<label className="text-sm font-semibold">Learner<select className={field} required value={form.learnerId} onChange={e=>set("learnerId",e.target.value)}><option value="">Choose learner</option>{learners.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
 {form.audience==="parent"&&<label className="text-sm font-semibold">Parent<select className={field} required value={form.parentId} onChange={e=>set("parentId",e.target.value)}><option value="">Choose parent</option>{parents.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {form.kind==="meeting"&&<label className="text-sm font-semibold">Meeting date and time (Nigeria)<input required type="datetime-local" className={field} value={form.meetingAt} onChange={e=>set("meetingAt",e.target.value)} /></label>}
 <label className="text-sm font-semibold">Title<input className={field} required maxLength={180} value={form.title} onChange={e=>set("title",e.target.value)}/></label><label className="text-sm font-semibold">Message<textarea className={field} required maxLength={2000} rows={4} value={form.body} onChange={e=>set("body",e.target.value)}/></label>
 <button className={btn} disabled={busy}>Publish {form.kind==="meeting"?"meeting":"announcement"}</button></form>}
 {<RecordPagination items={messages} renderItem={m=><details key={m.id} className="rounded-lg border p-3"><summary className="cursor-pointer break-words font-semibold">{m.title} · {m.published?"Published":"Withdrawn"} · {m.recipients.length} current contacts</summary><div className="mt-2 space-y-2 text-sm"><p className="whitespace-pre-wrap break-words">{m.body}</p>{m.meetingAt&&<p>{new Date(m.meetingAt).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}</p>}{m.published&&<button type="button" className={btn} disabled={busy} onClick={()=>{if(window.confirm("Withdraw this message?"))void run("withdraw",{id:m.id});}}>Withdraw</button>}{m.recipients.map(p=><div key={p.id} className="border-t pt-2 break-words">{p.name}{p.phone&&<a href={"tel:"+p.phone} className="ml-2 underline">Call</a>}{p.email&&m.published&&<a className="ml-2 underline" href={"mailto:"+p.email+"?subject="+encodeURIComponent(m.title)+"&body="+encodeURIComponent(m.body+(m.meetingAt?"\nMeeting: "+new Date(m.meetingAt).toLocaleString("en-NG",{timeZone:"Africa/Lagos"}):""))}>Email draft</a>}</div>)}</div></details>} />}
 </section>;
}
