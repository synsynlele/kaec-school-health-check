"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { actionDestination, focusActionDestination } from "@/components/khpos/actionDestination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { MeetingInvitees } from "./MeetingInvitees";
import { MeetingCallPanel } from "./MeetingCallPanel";
import { meetingEnd } from "@/lib/khpos/ops/call-plan";
import { isCurrentMeeting } from "@/lib/khpos/ops/meeting-lifecycle";
import { deriveMeetingFollowUps } from "@/lib/khpos/ops/meeting-followups";
import type { MeetingWorkspace } from "@/lib/khpos/ops/meetings";

const field = "w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900";
const button = "rounded-xl bg-blue-700 px-4 py-3 text-white disabled:opacity-50";
function date(value: string) { return new Date(value).toLocaleString(); }
export function MeetingsWorkspace({organisationId,initialMeeting=""}:{organisationId:string;initialMeeting?:string}) {
 const hq = organisationId === "hq";
 const supabase = useMemo(()=>createBrowserSupabaseClient(),[]);
 const [data,setData] = useState<MeetingWorkspace|null>(null);
 const [selected,setSelected] = useState(initialMeeting); const selectedRef = useRef(initialMeeting);
 const [error,setError] = useState(""); const [readError,setReadError]=useState(""); const [busy,setBusy] = useState(false);
 const [notice,setNotice] = useState("");
 const [history,setHistory]=useState(false);
 const [loadingRoster,setLoadingRoster]=useState(false);
 const rosterPending=useRef(false);
 const lastReadAt=useRef(0);
 const readingRoom=useRef<string|null>(null);
 const [showCreate,setShowCreate] = useState(false); const [search,setSearch] = useState("");
 const [title,setTitle]=useState(""); const [agenda,setAgenda]=useState("");
 const [starts,setStarts]=useState(""); const [hours,setHours]=useState(1);

 const [invitees,setInvitees]=useState<string[]>([]); const [message,setMessage]=useState("");
 const [decision,setDecision]=useState(""); const [action,setAction]=useState(""); const [owner,setOwner]=useState(""); const [due,setDue]=useState("");
 const [now,setNow] = useState(Date.now);
 const requestVersion = useRef(0);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15_000);return ()=>clearInterval(timer);},[]);
 const pendingRef = useRef(false); const mounted = useRef(true);
 const request = useCallback(async (input?:Record<string,unknown>, roomId=selectedRef.current) => {
  const version=++requestVersion.current;
  const session = await supabase?.auth.getSession(); const token=session?.data.session?.access_token;
  if (!token) throw new Error("Sign in to view your private meetings.");
  const response = await fetch(`/api/khpos/ops/meetings/${organisationId}${!input&&roomId?`?meeting=${roomId}`:""}`, {
   method:input?"POST":"GET",headers:{Authorization:`Bearer ${token}`, ...(input?{"Content-Type":"application/json"}:{})},
   ...(input?{body:JSON.stringify(input)}:{}),cache:"no-store"
  });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not load meetings.");
  if (mounted.current && version===requestVersion.current && roomId===selectedRef.current) setData(previous=>({...result.workspace,people:result.workspace.people.length?result.workspace.people:previous?.people??[]}));
  return result.workspace as MeetingWorkspace;
 },[organisationId,supabase]);
 useEffect(()=>{
  mounted.current=true; selectedRef.current=selected;
  let stopped=false; let timer:ReturnType<typeof setTimeout>;
  async function readOnce() {
   if (stopped || pendingRef.current || readingRoom.current===selected ||
       document.visibilityState!=="visible") return;
   readingRoom.current=selected;
   try {
    await request(undefined,selected);
    if(!stopped && selectedRef.current===selected) {
     lastReadAt.current=Date.now();
     setReadError("");
    }
   } catch(e) {
    if(!stopped && selectedRef.current===selected) {
     setReadError(e instanceof Error?e.message:"Could not refresh meetings.");
     // Keep the last successful list visible when an intermittent read fails.
    }
   } finally {
    if(readingRoom.current===selected) readingRoom.current=null;
   }
  }
  async function refresh() {
   await readOnce();
   if(!stopped) timer=setTimeout(refresh,30000);
  }
  let resumeTimer:ReturnType<typeof setTimeout>;
  const resume=()=>{
   clearTimeout(resumeTimer);
   resumeTimer=setTimeout(()=>{
    if(!stopped && Date.now()-lastReadAt.current>=8000) void readOnce();
   },500);
  };
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("focus",resume);
  void refresh();
  return ()=>{
   stopped=true; clearTimeout(timer); clearTimeout(resumeTimer);
   document.removeEventListener("visibilitychange",resume);
   window.removeEventListener("focus",resume);
   mounted.current=false;
  };
 },[selected,request]);
 useEffect(()=>{
  if(!supabase||!selected)return;
  const channel=supabase.channel(`meeting:${selected}`).on("postgres_changes",{event:"INSERT",schema:"public",table:"khpos_meeting_messages",filter:`meeting_id=eq.${selected}`},()=>{
   if(document.visibilityState==="visible"&&!pendingRef.current)void request().catch(e=>setReadError(e.message));
  }).on("postgres_changes",{event:"UPDATE",schema:"public",table:"khpos_meetings",filter:`id=eq.${selected}`},()=>{
   if(document.visibilityState==="visible"&&!pendingRef.current)void request().catch(e=>setReadError(e.message));
  }).subscribe();
  return ()=>{void supabase.removeChannel(channel);};
 },[supabase,selected,request]);
 useEffect(()=>{
  const subscription=supabase?.auth.onAuthStateChange(event=>{
   if(event==="SIGNED_OUT"){setData(null);setSelected("");selectedRef.current="";}
  });
  return ()=>subscription?.data.subscription.unsubscribe();
 },[supabase]);
 async function prepareCreate() {
  if(showCreate) { setShowCreate(false); return; }
  setShowCreate(true);
  if(data?.people.length || rosterPending.current) return;
  rosterPending.current=true;
  setLoadingRoster(true);
  try {
   const session=await supabase?.auth.getSession();
   const token=session?.data.session?.access_token;
   if(!token) throw new Error("Sign in to load meeting recipients.");
   const response=await fetch(`/api/khpos/ops/meetings/${organisationId}?roster=1`, {
    headers:{Authorization:`Bearer ${token}`},cache:"no-store",
   });
   const body=(await response.json()) as {workspace?:MeetingWorkspace;error?:string};
   if(!response.ok || !body.workspace) throw new Error(body.error||"Meeting recipients could not be loaded.");
   if(mounted.current) {
    setData(previous=>previous?{...previous,people:body.workspace!.people}:body.workspace!);
    setError("");
   }
  } catch(e) {
   if(mounted.current)setError(e instanceof Error?e.message:"Could not load meeting recipients.");
  } finally {
   rosterPending.current=false;
   if(mounted.current)setLoadingRoster(false);
  }
 }
 async function save(input:Record<string,unknown>, done:()=>void) {
  if(pendingRef.current)return; pendingRef.current=true;setBusy(true);setError("");setNotice("");
  try { const updated=await request(input); if(input.mode==="create"&&updated.room){selectedRef.current=updated.room.meeting.id;setSelected(updated.room.meeting.id);setData(previous=>({...updated,people:previous?.people??[]}));} done();setReadError(""); }
  catch(e){setError(e instanceof Error?e.message:"Could not save.");}
  finally{pendingRef.current=false;setBusy(false);}
 }
 const visibleError=error||readError;
 const listedMeetings=(data?.meetings??[]).filter(m=>history?!isCurrentMeeting(m,now):isCurrentMeeting(m,now)).filter(m=>m.title.toLowerCase().includes(search.toLowerCase()));
 const room=data?.room; const host=!!room&&room.meeting.created_by===data?.userId&&data.canCreate;
 const canDelete=host&&!!room&&!isCurrentMeeting(room.meeting,now);
 function deleteMeeting() {
  if(!room||!canDelete||busy)return;
  if(!window.confirm(`Delete “${room.meeting.title}” from meeting history for everyone invited? Its discussion and decisions will be permanently removed. Assigned follow-up tasks will stay in Today or HQ Work. This cannot be undone.`))return;
  void save({mode:"delete",meetingId:room.meeting.id,confirmed:true},()=>{
   ++requestVersion.current;
   selectedRef.current="";setSelected("");
   setData(previous=>previous?{...previous,room:null}:previous);
   const url=new URL(window.location.href);url.searchParams.delete("meeting");
   window.history.replaceState(window.history.state,"",url);
   setNotice("Meeting deleted. Assigned follow-up tasks remain available.");
  });
 }
 const writable=!!room&&!["closed","cancelled"].includes(room.meeting.status);
 const followUpDrafts=room ? deriveMeetingFollowUps({
   decisions:room.decisions,messages:room.messages,existingActions:room.actions,
 }) : [];
 return <main className="khpos-interface-page mx-auto max-w-7xl space-y-6 px-4 py-8 text-slate-900">
      <ActionFeedback busy={Boolean(busy)} error={error ?? ""} notice={notice} onDismiss={() => { setError("");setNotice(""); }} />
  <Link href={hq?"/khpos/hq":`/khpos/${organisationId}/work`} className="text-blue-700">{hq?"← KAEC HQ":"← Today"}</Link>
  <header className="khpos-interface-card flex flex-wrap items-start justify-between gap-4 p-5 sm:p-7"><div><h1 className="text-3xl font-black tracking-tight text-slate-950">{hq?"KAEC HQ meetings":"Private meetings"}</h1><p className="mt-2 text-slate-600">Discuss. Agree. Assign. Follow through.</p></div>
  {data?.canCreate&&<button className={button} onClick={()=>void prepareCreate()}>{showCreate?"Close form":"Schedule a meeting"}</button>}</header>
  {visibleError&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{visibleError}</p>}
  {!data&&!visibleError&&<LoadingScreen />}
  {showCreate&&<form {...actionDestination} className="space-y-4 rounded-2xl border bg-white p-5" onSubmit={e=>{e.preventDefault();void save({mode:"create",title,agenda,startsAt:new Date(starts).toISOString(),endsAt:meetingEnd(starts,hours),callUrl:"",callParts:[],participants:invitees},()=>{setShowCreate(false);setTitle("");setAgenda("");setInvitees([]);setHours(1);});}}>
   <h2 className="text-xl font-semibold">Plan a private meeting</h2>
   <label className="block">Meeting title<input required maxLength={160} className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label className="block">Agenda<textarea required maxLength={4000} className={field} value={agenda} onChange={e=>setAgenda(e.target.value)} placeholder="What must we discuss and decide?"/></label>
   <div className="grid gap-4 sm:grid-cols-2"><label>Starts (your local time)<input required type="datetime-local" className={field} value={starts} onChange={e=>setStarts(e.target.value)}/></label><label>Meeting length<select className={field} value={hours} onChange={e=>setHours(Number(e.target.value))}>{[1,2,3,4,5,6].map(h=><option key={h} value={h}>{h} {h===1?"hour":"hours"}</option>)}</select></label></div>
   {starts&&<p className="text-sm">Planned end: {date(meetingEnd(starts,hours))}</p>}
   <p className="rounded-xl bg-blue-50 p-4 text-sm">Voice and video calls open inside this meeting room. You can join with your camera off for an audio meeting. Text discussions and follow-ups remain available here.</p>
   {loadingRoster && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm font-semibold text-blue-900">Finding permitted meeting recipients</p>}
   <MeetingInvitees people={data?.people??[]} userId={data?.userId??""} hq={hq} selected={invitees} onChange={setInvitees} disabled={busy||loadingRoster} />
   <button disabled={busy||loadingRoster||!invitees.length} className={button}>Save meeting</button>
  </form>}
  <p className="text-sm text-slate-600">Meetings move to History when their scheduled time ends, or when the host closes or cancels them.</p>
  {history&&<p className="text-sm text-slate-600">To delete a past meeting you hosted, open it and choose Delete meeting.</p>}
  <div className="grid gap-5 lg:grid-cols-[280px_1fr]"><aside className="khpos-interface-card min-w-0 space-y-3 p-4"><div className="khpos-horizontal-nav"><button className="rounded-xl border p-2" aria-pressed={!history} onClick={()=>setHistory(false)}>Upcoming & active</button><button className="rounded-xl border p-2" aria-pressed={history} onClick={()=>setHistory(true)}>History</button></div><label className="block">Find a meeting<input type="search" className={field} value={search} onChange={e=>setSearch(e.target.value)}/></label>
   {data&&!listedMeetings.length&&<p role="status" className="rounded-xl border bg-white p-4 text-sm text-slate-600">{search?"No meetings match your search.":history?"No past meetings yet.":"No upcoming or active meetings."}</p>}
   {<RecordPagination items={listedMeetings} renderItem={m=><button key={m.id} onClick={()=>{if(!busy){if(selected===m.id){focusActionDestination(document.getElementById("meeting-room"));return;}setData(d=>d?{...d,room:null}:d);selectedRef.current=m.id;setSelected(m.id);}}} className={`w-full rounded-xl border p-4 text-left ${selected===m.id?"border-blue-700 bg-blue-50":"bg-white"}`}><strong className="block">{m.title}</strong><span className="block text-sm">{date(m.starts_at)}</span><span className="text-sm capitalize">{isCurrentMeeting(m,now)||["closed","cancelled"].includes(m.status)?m.status:"Time ended"}</span></button>} />}
   {data&&!data.meetings.length&&<p className="rounded-xl bg-slate-100 p-4">No meetings yet. Your invitations will appear here.</p>}
  </aside>
  {room?<section id="meeting-room" key={room.meeting.id} {...actionDestination} className="khpos-interface-card space-y-5 p-5">
   <div><p className="text-sm capitalize text-blue-700">{room.meeting.status}</p><h2 className="text-2xl font-bold">{room.meeting.title}</h2><p>{date(room.meeting.starts_at)} – {date(room.meeting.ends_at)}</p><p className="mt-3 whitespace-pre-wrap">{room.meeting.agenda}</p></div>
   <button className="text-blue-700 underline" onClick={()=>void navigator.clipboard.writeText(`${window.location.origin}/khpos/${organisationId}/meetings?meeting=${selected}`).catch(()=>setError("Could not copy the link. Open this meeting using its invitation."))}>Copy meeting link</button>
   {canDelete&&<button disabled={busy} className="ml-4 rounded-xl border border-red-300 px-4 py-3 font-semibold text-red-700 disabled:opacity-50" onClick={deleteMeeting}>Delete meeting</button>}
   <details><summary>Invited people ({room.participants.length})</summary><ul className="mt-2 space-y-1">{room.participants.map(p=><li key={p.user_id} className="rounded-lg bg-slate-50 p-2"><span className="block font-semibold">{p.name}</span>{p.email&&<span className="block break-all text-sm text-slate-600">{p.email}</span>}</li>)}</ul></details>
   <MeetingCallPanel key={room.meeting.id} meeting={room.meeting} organisationId={organisationId} onJoined={host&&room.meeting.status==="scheduled"?()=>void save({mode:"status",meetingId:selected,status:"live"},()=>{}):undefined} />
   {host&&writable&&<div className="flex flex-wrap gap-2">{room.meeting.status==="scheduled"&&<button disabled={busy} className={button} onClick={()=>void save({mode:"status",meetingId:selected,status:"live"},()=>{})}>Start meeting</button>}<button disabled={busy} className="rounded-xl border p-3" onClick={()=>{if(window.confirm("Close this meeting? Its discussion and outcomes will become read-only. Today tasks remain active."))void save({mode:"status",meetingId:selected,status:"closed"},()=>{});}}>Close meeting</button><button disabled={busy} className="rounded-xl border p-3" onClick={()=>{if(window.confirm("Cancel this meeting? Existing Today tasks will remain active."))void save({mode:"status",meetingId:selected,status:"cancelled"},()=>{});}}>Cancel meeting</button></div>}
   <div><h3 className="text-lg font-bold">Discussion</h3><p className="text-sm text-slate-500">Latest 100 messages. Live updates while connected; checks again every 30 seconds.</p><div className="my-3 max-h-96 space-y-3 overflow-y-auto" role="log" aria-label="Meeting discussion">{<RecordPagination items={room.messages} renderItem={m=><article key={m.id} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-600">{m.author_name} · {date(m.created_at)}</p><p className="whitespace-pre-wrap break-words">{m.body}</p></article>} />}{!room.messages.length&&<p>No messages yet.</p>}</div>
   {writable&&<form onSubmit={e=>{e.preventDefault();void save({mode:"message",meetingId:selected,id:crypto.randomUUID(),body:message},()=>setMessage(""));}} className="space-y-2"><label className="block">Your message<textarea required maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)} className={field}/></label><button disabled={busy||!message.trim()} className={button}>Send</button></form>}</div>
   <div><h3 className="text-lg font-bold">Agreed decisions</h3><ul className="my-3 space-y-2">{<RecordPagination items={room.decisions} list="list" renderItem={d=><li key={d.id} className="whitespace-pre-wrap rounded-xl bg-blue-50 p-3">{d.body}</li>} />}</ul>
   {host&&writable&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void save({mode:"decision",meetingId:selected,id:crypto.randomUUID(),body:decision},()=>setDecision(""));}}><label className="block">Record a decision<textarea required maxLength={4000} className={field} value={decision} onChange={e=>setDecision(e.target.value)}/></label><button disabled={busy||!decision.trim()} className={button}>Save decision</button></form>}</div>
   <div><h3 className="text-lg font-bold">Assigned follow-ups</h3><p className="text-sm text-slate-600">{hq?"Actions appear in the responsible colleague’s HQ Work queue. Record evidence and completion there.":"Actions appear in the responsible person’s Today queue. Completion evidence is recorded there."}</p><ul className="my-3 space-y-2">{<RecordPagination items={room.actions} list="list" renderItem={a=><li className="rounded-xl border p-3" key={a.id}><strong>{a.title}</strong><p>{a.owner_name} · Due {date(a.due_at)}</p><p className="capitalize">{a.status.replaceAll("_"," ")}</p></li>} />}</ul>
   {host&&writable&&followUpDrafts.length>0&&<aside className="my-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
   <p className="text-xs font-black uppercase text-brand-800">Suggested commitments · No AI tokens</p>
   <p className="mt-2 text-sm text-brand-950">Explicitly marked Action:, Task: or Follow-up: in the private meeting's own messages or decisions. Select one to prepare an assignment; then choose the responsible attendee and deadline yourself.</p>
   <div className="mt-3 space-y-2">{<RecordPagination items={followUpDrafts} renderItem={d=><button key={d.id} type="button" disabled={busy}
     className="block w-full rounded-xl border border-brand-200 bg-white p-3 text-left text-sm font-semibold text-brand-950"
     onClick={()=>{setAction(d.title);setOwner("");setDue("");focusActionDestination(document.getElementById("meeting-follow-up-form"));}}>
      Prepare: {d.title}
   </button>} />}</div>
  </aside>}
  {host&&writable&&<form id="meeting-follow-up-form" tabIndex={-1} className="space-y-3" onSubmit={e=>{e.preventDefault();void save({mode:"action",meetingId:selected,id:crypto.randomUUID(),title:action,ownerId:owner,dueAt:new Date(due).toISOString()},()=>{setAction("");setOwner("");setDue("");});}}><label className="block">What needs to happen?<input required maxLength={160} className={field} value={action} minLength={hq?4:1} onChange={e=>setAction(e.target.value)}/></label><label className="block">Who is responsible?<select required className={field} value={owner} onChange={e=>setOwner(e.target.value)}><option value="">{hq?"Choose an invited HQ colleague":"Choose an invited school staff member"}</option>{room.participants.filter(p=>!hq||p.is_hq).map(p=><option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select></label><label className="block">Deadline<input required type="datetime-local" className={field} value={due} onChange={e=>setDue(e.target.value)}/></label><button disabled={busy} className={button}>{hq?"Assign in HQ Work":"Assign in Today"}</button></form>}</div>
  </section>:<section className="rounded-2xl bg-slate-50 p-6"><h2 className="text-xl font-semibold">A clear record of every commitment</h2><p className="mt-2">Open an invited meeting to discuss the agenda, see decisions and check follow-ups.</p></section>}
  </div>
 </main>;
}
