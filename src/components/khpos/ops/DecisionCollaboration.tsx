"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import { useEffect, useState } from "react";
import type {DecisionShare,DecisionShareOption} from "@/lib/khpos/ops/decisions";

const field="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-sm";
const guidanceLabels={endorse:"Endorse approval",return:"Recommend return for correction",reject:"Recommend rejection",clarify:"Request clarification"} as const;
const button="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:opacity-40";

export function DecisionShareControls({options,shares,busy,onSend}:{options:DecisionShareOption[];shares:DecisionShare[];busy:boolean;onSend:(action:string,input:Record<string,unknown>)=>Promise<boolean>}) {
 const [open,setOpen]=useState<"consult"|"copy"|null>(null);
 const [recipient,setRecipient]=useState("");
 const [note,setNote]=useState("");
 const choices=options.filter(option=>open!=="consult"||option.canConsult);
 const waiting=shares.some(share=>share.kind==="consult"&&share.status==="pending");
 if(!options.length&&!shares.length)return null;
 return <section className="mt-5 space-y-3 rounded-2xl border border-brand-200 bg-brand-50 p-4">
   <h3 className="text-sm font-black text-brand-950">Leadership consultation & copies</h3>
   {waiting&&<p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-950" role="status">Awaiting senior guidance. Final approval is locked until the recommendation arrives or the consultation is cancelled with a reason.</p>}
   {shares.length>0&&<div className="space-y-2">{shares.map(share=><a key={share.id} href={"#decision-share-"+share.id} className="block rounded-xl border border-brand-100 bg-white p-3 text-sm"><strong>{share.kind==="consult"?"Guidance":"Copy"} · {share.recipientName}</strong><span className="block text-xs capitalize text-slate-600">{share.status}</span>{share.response&&share.status==="responded"&&<span className="mt-1 block whitespace-pre-wrap break-words">{share.guidance&&<strong>{guidanceLabels[share.guidance]}: </strong>}{share.response}</span>}</a>)}</div>}
   <div className="flex flex-wrap gap-2">
    {options.some(option=>option.canConsult)&&<button type="button" className={button} disabled={busy} onClick={()=>{setOpen(open==="consult"?null:"consult");setRecipient("");setNote("");}}>Forward for senior review</button>}
    {options.length>0&&<button type="button" className={button} disabled={busy} onClick={()=>{setOpen(open==="copy"?null:"copy");setRecipient("");setNote("");}}>Copy a leader</button>}
   </div>
   {open&&<form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(!choices.some(o=>o.assignmentId===recipient)||!note.trim())return;if(await onSend(open,{recipientAssignmentId:recipient,note:note.trim()})){setOpen(null);setRecipient("");setNote("");}}}>
    <p className="text-xs leading-5 text-slate-700">{open==="consult"?"A higher leader in the reporting chain reviews this request and sends guidance back. The designated approver makes the final decision.":"The selected leader receives a read-only copy for awareness. This does not change who can approve."}</p>
    <label className="block text-sm font-bold">Leader<select className={field} required value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="">Choose leader</option>{choices.map(option=><option key={option.assignmentId} value={option.assignmentId}>{option.label}</option>)}</select></label>
    <label className="block text-sm font-bold">{open==="consult"?"What guidance do you need?":"Why are you copying this leader?"}<textarea className={field} rows={3} maxLength={3000} required value={note} onChange={e=>setNote(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button className={button+" border-brand-700 text-brand-800"} disabled={busy||!recipient||!note.trim()}>{open==="consult"?"Send for guidance":"Send copy"}</button><button type="button" className={button} onClick={()=>setOpen(null)}>Cancel</button></div>
   </form>}
 </section>;
}

export function DecisionCollaborationInbox({shares,busyId,onAction}:{shares:DecisionShare[];busyId:string|null;onAction:(decisionId:string,action:string,input:Record<string,unknown>,shareId:string)=>Promise<boolean>}) {
 const [history,setHistory]=useState(false);
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [guidance,setGuidance]=useState<Record<string,string>>({});
 const [focused,setFocused]=useState("");
 useEffect(()=>{
  const reveal=()=>{const hash=window.location.hash.slice(1);if(/^decision-share-[0-9a-f-]{36}$/i.test(hash)){setFocused(hash.slice("decision-share-".length));}};
  reveal();window.addEventListener("hashchange",reveal);return()=>window.removeEventListener("hashchange",reveal);
 },[]);
 useEffect(()=>{if(focused&&shares.some(s=>s.id===focused))window.requestAnimationFrame(()=>document.getElementById("decision-share-"+focused)?.scrollIntoView({block:"start",behavior:"smooth"}));},[focused,shares]);
 const visible=shares.filter(s=>history||s.status==="pending"||s.needsSenderReview||s.id===focused);
 if(!shares.length)return null;
 return <section className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-black">Leadership correspondence</h2><button type="button" className={button} onClick={()=>setHistory(!history)}>{history?"Show pending only":"Show history"}</button></div>
   {!visible.length&&<p className="text-sm text-slate-600">No pending consultations or copies.</p>}
   {<RecordPagination preserveDrafts items={visible} renderItem={share=>{
    const note=notes[share.id]??"";
    const busy=busyId===share.id;
    const act=async(action:string)=>{if(await onAction(share.decisionId,action,{shareId:share.id,note:note.trim(),guidance:guidance[share.id]},share.id))setNotes(n=>({...n,[share.id]:""}));};
    return <details key={share.id} id={"decision-share-"+share.id} open={share.id===focused||undefined} className="scroll-mt-28 rounded-xl border border-slate-200 bg-slate-50 p-3">
     <summary className="cursor-pointer font-bold text-sm">{share.kind==="consult"?"Senior guidance":"Copied for awareness"} · {share.title} · {share.status}</summary>
     <div className="mt-3 space-y-3 text-sm">
       <p className="text-xs text-slate-600">From {share.senderName} · To {share.recipientName} · {new Date(share.createdAt).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})}</p>
       <p className="whitespace-pre-wrap break-words">{share.context}</p>
       {share.recommendation&&<p className="whitespace-pre-wrap break-words"><strong>Original recommendation:</strong> {share.recommendation}</p>}
       <p className="whitespace-pre-wrap break-words"><strong>Forwarding note:</strong> {share.note}</p>
       {share.response&&<p className="whitespace-pre-wrap break-words rounded-lg bg-white p-3"><strong>{share.status==="cancelled"?"Cancellation reason":share.guidance?guidanceLabels[share.guidance]:"Senior guidance"}:</strong> {share.response}</p>}
       <p className="text-xs text-slate-600">Original request: {share.decisionStatus}. Only its designated authority may make the final decision.</p>
       {share.isRecipient&&share.status==="pending"&&share.kind==="consult"&&<label className="block text-sm font-bold">Your recommendation<select className={field} value={guidance[share.id]??""} onChange={e=>setGuidance(g=>({...g,[share.id]:e.target.value}))}><option value="">Choose a recommendation</option>{Object.entries(guidanceLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
       {share.status==="pending"&&((share.isRecipient&&share.kind==="consult")||share.canManage)&&<label className="block text-sm font-bold">{share.isRecipient?"Reason for recommendation":"Reason to cancel (if necessary)"}<textarea className={field} rows={3} maxLength={3000} value={note} onChange={e=>setNotes(n=>({...n,[share.id]:e.target.value}))}/></label>}
       <div className="flex flex-wrap gap-2">
       {share.isRecipient&&share.status==="pending"&&share.kind==="consult"&&<button type="button" className={button} disabled={busy||!note.trim()||!guidance[share.id]} onClick={()=>void act("respond")}>Send guidance back</button>}
       {share.isRecipient&&share.status==="pending"&&share.kind==="copy"&&<button type="button" className={button} disabled={busy} onClick={()=>void act("acknowledge")}>Acknowledge copy</button>}
       {share.canManage&&share.status==="pending"&&<button type="button" className={button} disabled={busy||note.trim().length<5} onClick={()=>void act("cancel")}>Cancel {share.kind==="consult"?"consultation":"copy"}</button>}
       {share.needsSenderReview&&<button type="button" className={button} disabled={busy} onClick={()=>void act("seen")}>Mark guidance read</button>}
       </div>
     </div>
    </details>;
   }} />}
 </section>;
}
