"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { actionDestination, focusActionDestination } from "@/components/khpos/actionDestination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { attendanceReminderDay, scheduledPeriodToday, calendarPauseForDay, nextRegularLessonDay, openClassToday, missedClassCheckouts } from "@/lib/khpos/ops/attendance-guidance";

import { TeacherAttendanceSettings } from "./TeacherAttendanceSettings";
import { TeacherAttendanceHistory } from "./TeacherAttendanceHistory";
import { PublishLearnerSchedule } from "./PublishLearnerSchedule";
import { ActionFeedback } from "./ActionFeedback";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { announceKhposActivityChanged, KHPOS_ACTIVITY_CHANGED } from "@/lib/khpos/ops/action-events";
import { BookOpenCheck, CalendarClock, CheckCircle2, ClipboardCheck, School, UsersRound } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { KhposOpsAcademicDeliveryWorkspace } from "@/lib/khpos/ops/academic-delivery";
import type { KhposHqlsDomain } from "@/lib/khpos/ops/presence";
import type { KhposPresenceWorkspace, KhposPresenceHistory, WeeklyClassRecord } from "@/lib/khpos/ops/presence";

import { useAttendanceLocation } from "@/components/khpos/useAttendanceLocation";
import { AttendanceLocationEvidence } from "@/components/khpos/AttendanceLocationEvidence";
import { CampusLocationPanel } from "@/components/khpos/CampusLocationPanel";
import { needsLocationReview } from "@/lib/khpos/attendance-location";

import { AssessmentTimetable } from "./AssessmentTimetable";
import { WeeklyTimetableTable } from "./WeeklyTimetableTable";
import { AttendanceSaveUnconfirmed, isSchoolAttendance, saveSchoolAttendance, type AttendanceWriteResponse } from "@/lib/khpos/ops/attendance-save";
import { createAttendanceRefreshGate, needsTeachingAssignments } from "@/lib/khpos/ops/attendance-refresh";
import { TimetableRollover } from "./TimetableRollover";
import { findScheduleCollisions } from "@/lib/khpos/ops/schedule-assist";

type Panel = "day" | "exams" | "lessons" | "hqls" | "leaders";
type HistoryCategory = "school" | "class";
type HistorySort = "newest" | "oldest" | "name";
type HistoryFilter = { query:string; sort:HistorySort; page:number };
type Domain = { code:string; name:string; test:string; automatic?:string };
const LEGACY_HQLS: Domain[] = [
 {code:"awakening",name:"1. AWAKENING",test:"Students are pulled into a problem, scenario or tension before definitions and explanation.",automatic:'Teacher starts with “Today we are learning…”'},
 {code:"exploration",name:"2. EXPLORATION",test:"Multiple students reveal crude, incomplete or wrong thinking without premature correction.",automatic:'Teacher says “That’s wrong” during this phase.'},
 {code:"micro_illumination",name:"3. MICRO-ILLUMINATION",test:"Teacher offers only minimal orientation; the learner remains responsible for the work.",automatic:"Full teaching before first student attempt."},
 {code:"first_trial",name:"4. TRIAL",test:"Learners struggle productively, independently or collaboratively, without being rescued.",automatic:"Teacher corrects work during first attempt."},
 {code:"full_illumination",name:"5. FULL ILLUMINATION",test:"Teaching follows student effort and addresses observed misconceptions.",automatic:"Teaching occurred before struggle."},
 {code:"second_trial",name:"6. SECOND TRIAL",test:"Learners attempt again, apply understanding and explain improvement."},
 {code:"integration",name:"7. INTEGRATION",test:"Learners reflect on their changed thinking and connections to life or identity.",automatic:"Lesson ends immediately after task completion."},
 {code:"teacher_role_fidelity",name:"8. TEACHER ROLE FIDELITY",test:"Teacher guides with questions rather than dominating learners' thinking."}
];
// New observations follow the current six-stage method; the teacher role is
// evaluated independently. Legacy observations retain their original labels.
const HQLS: Domain[] = [
 ...LEGACY_HQLS.slice(0,5),
 {code:"reflection",name:"6. REFLECTION",test:"Learners explain what changed in their thinking, show evidence of improvement, and connect their learning to an independent application or real-world use.",automatic:"Lesson ends immediately after task completion."},
 {...LEGACY_HQLS[7],name:"TEACHER ROLE FIDELITY (separate criterion)"}
];
const WEEKDAYS = ["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const emptyRating = {score:"",evidence:"",automaticFailure:false};
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none";
const box = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
function timeString(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",hour:"2-digit",minute:"2-digit",hour12:true}).format(new Date(iso));
}
function schoolDayLabel(day: string) {
  const value = new Date(day + "T12:00:00Z");
  return Number.isFinite(value.getTime())
    ? new Intl.DateTimeFormat("en-NG",{timeZone:"UTC",weekday:"short",day:"numeric",month:"short"}).format(value)
    : day;
}
function dateTime(iso:string|null|undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"}).format(new Date(iso));
}
function possibleToday(date:string,weekday:number) {
  return date ? new Date(date+"T12:00:00Z").getUTCDay()===weekday%7:false;
}
function ratingText(score:number) { return score===3?"Strong":score===2?"Partial":"Weak"; }


type TeachingGroupKind = "" | "whole_class" | "department" | "elective" | "custom";

/** A deliberate school-managed declaration, not an inferred subject-to-track map. */
function TeachingGroupFields({ initial, isNew = false }: {
  initial?: Pick<KhposPresenceWorkspace["periods"][number],
    "teachingGroupKind" | "teachingGroupLabel" | "parallelBlockLabel" | "parallelVerified">;
  isNew?: boolean;
}) {
  const [kind, setKind] = useState<TeachingGroupKind>(initial?.teachingGroupKind ?? (isNew ? "whole_class" : ""));
  const [group, setGroup] = useState(initial?.teachingGroupLabel ?? "");
  const [block, setBlock] = useState(initial?.parallelBlockLabel ?? "");
  const [verified, setVerified] = useState(Boolean(initial?.parallelVerified));
  const split = kind !== "" && kind !== "whole_class";
  return (
    <fieldset className="sm:col-span-2 space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
      <legend className="px-1 text-sm font-black text-indigo-950">Learners attending this lesson</legend>
      <p className="text-xs leading-5 text-indigo-900">
        Choose whole class or a smaller departmental/elective group. Two subjects may run
        together only when the school confirms they have different learners, teachers and rooms.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold text-slate-800">Teaching group type
          <select className={field + " mt-1"} name="teachingGroupKind" value={kind}
            onChange={event => { setKind(event.target.value as TeachingGroupKind); setVerified(false); }}>
            {!isNew && <option value="">Not classified yet (needs review)</option>}
            <option value="whole_class">Whole class — all learners</option>
            <option value="department">Department — Science, Arts, Commercial…</option>
            <option value="elective">Elective subject group</option>
            <option value="custom">Other defined learner group</option>
          </select>
        </label>
        {split && <label className="text-sm font-bold text-slate-800">Group name
          <input className={field + " mt-1"} name="teachingGroupLabel" required minLength={2} maxLength={80}
            placeholder="e.g. Science, Arts, Biology Group A" value={group}
            onChange={event => {setGroup(event.target.value); setVerified(false);}} />
        </label>}
        {split && <label className="text-sm font-bold text-slate-800 sm:col-span-2">Shared parallel block (optional)
          <input className={field + " mt-1"} name="parallelBlockLabel" maxLength={60} minLength={2}
            placeholder="e.g. SS2 Monday period 3" value={block}
            onChange={event => {setBlock(event.target.value); setVerified(false);}} />
          <span className="mt-1 block text-xs font-normal text-slate-600">
            Use exactly the same block name for every lesson running in this parallel session.
          </span>
        </label>}
      </div>
      {split && block.trim() && <label className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-white p-3 text-xs font-semibold leading-5 text-slate-800">
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-indigo-700"
          name="parallelVerified" checked={verified} onChange={event => setVerified(event.target.checked)} />
        I have verified that this group has no learners attending another group in this parallel block.
        This confirmation is recorded against my school leadership account.
      </label>}
      {split && <p className="text-xs leading-5 text-indigo-900">
        Without explicit confirmation on <strong>both lessons</strong>, the overlap stays marked for review.
        The same teacher or room is always treated as a clash.
      </p>}
    </fieldset>
  );
}
function getTeachingGroupFields(form: FormData): Record<string, string | boolean> {
  const kind = String(form.get("teachingGroupKind") ?? "");
  if (!kind) return {}; // A legacy, unclassified lesson can still be edited without reclassification.
  return {
    teachingGroupKind: kind,
    teachingGroupLabel: String(form.get("teachingGroupLabel") ?? ""),
    parallelBlockLabel: String(form.get("parallelBlockLabel") ?? ""),
    parallelVerified: form.get("parallelVerified") === "on",
  };
}

export function TeacherPresenceWorkspace({organisationId,initialTab="day"}:{organisationId:string;initialTab?:"day"|"lessons"|"exams"}) {
  const refreshGate=useRef(createAttendanceRefreshGate());
  const [attendanceRevision,setAttendanceRevision]=useState(0);
  const locationCapture=useAttendanceLocation();
  const [locationNote,setLocationNote]=useState("");
  const [exceptionsOnly,setExceptionsOnly]=useState(false);
  const supabase=useMemo(()=>createBrowserSupabaseClient(),[]);
  const [data,setData]=useState<KhposPresenceWorkspace|null>(null);
  const [academicSnapshot,setAcademicSnapshot]=useState<{school:string;workspace:KhposOpsAcademicDeliveryWorkspace}|null>(null);
  const academic=academicSnapshot?.school===organisationId ? academicSnapshot.workspace : null;
  const [academicError,setAcademicError]=useState("");
  const [academicRetry,setAcademicRetry]=useState(0);
  const [correctionCategory, setCorrectionCategory] = useState<"class" | "school" | "missed" | null>(null);
  const [tab,setTab]=useState<Panel>(initialTab);
  const [editingPeriod, setEditingPeriod] = useState("");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [needsStatusCheck,setNeedsStatusCheck]=useState(false);
  const [notice,setNotice]=useState("");
  const [campusId,setCampusId]=useState("");
  const [weekday,setWeekday]=useState("1");
  const [start,setStart]=useState("08:00");
  const [end,setEnd]=useState("09:30");
  const [room,setRoom]=useState("");
  const [scheduleStream,setScheduleStream]=useState("");
  const [hqlsStream,setHqlsStream]=useState("");
  const [hqlsSession,setHqlsSession]=useState("");
  const [hqlsMode,setHqlsMode]=useState<"full"|"walk">("full");
  const [ratings,setRatings]=useState<Record<string,{score:string;evidence:string;automaticFailure:boolean}>>({});
  const [strengths,setStrengths]=useState("");
  const [improvement,setImprovement]=useState("");
  const [coachingAction,setCoachingAction]=useState("");
  const [coachingDue,setCoachingDue]=useState("");
  const [lessonTopics,setLessonTopics]=useState<Record<string,string>>({});
  const [lessonOutcome,setLessonOutcome]=useState<Record<string,string>>({});
  const [lessonNotes,setLessonNotes]=useState<Record<string,string>>({});
  const [responses,setResponses]=useState<Record<string,string>>({});
  const [reconcileReason,setReconcileReason]=useState("");
  const [historyCategory,setHistoryCategory]=useState<HistoryCategory>("school");
  const [historyPageSize,setHistoryPageSize]=useState<20|50>(20);
  const [historyFilters,setHistoryFilters]=useState<Record<HistoryCategory,HistoryFilter>>({
    school:{query:"",sort:"newest",page:0},class:{query:"",sort:"newest",page:0}
  });
  const [presenceHistory,setPresenceHistory]=useState<KhposPresenceHistory & {
    category:HistoryCategory; search:string; sort:HistorySort; total:number
  }|null>(null);
  const [historyFrom,setHistoryFrom]=useState("");
  const [historyTo,setHistoryTo]=useState("");
  const [historyBusy,setHistoryBusy]=useState(false);
  const [historyError,setHistoryError]=useState("");
  const [lessonQuery,setLessonQuery]=useState("");
  const [lessonDay,setLessonDay]=useState("");
  const [timetableCampus, setTimetableCampus] = useState("");
  const [week, setWeek] = useState<{ from: string; to: string; records: WeeklyClassRecord[] } | null>(null);
  const [weekError, setWeekError] = useState("");
  const [attendanceNow, setAttendanceNow] = useState(Date.now);
  useEffect(() => {
    if (tab !== "lessons") return;
    const timer = window.setInterval(() => setAttendanceNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [tab]);
  useEffect(() => {
    if (tab !== "lessons") return;
    const controller = new AbortController();
    authWeek().catch(error => { if (!controller.signal.aborted) setWeekError(error.message); });
    async function authWeek() {
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Sign in to view the weekly attendance records.");
      const response = await fetch(`/api/khpos/ops/presence/${organisationId}?week=1`, {
        headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: controller.signal,
      });
      if (!response.ok) throw new Error("Weekly attendance records could not be loaded.");
      const result = await response.json();
      if (!controller.signal.aborted) { setWeek(result); setWeekError(""); }
    }
    return () => controller.abort();
  }, [tab, supabase, organisationId, attendanceRevision]);
  const requestKey=useRef<string|null>(null);

  const authToken=useCallback(async()=>{
    if(!supabase) throw new Error("KHP-OS sign-in is not configured.");
    const {data:session}=await supabase.auth.getSession();
    if(!session.session?.access_token) throw new Error("Your session has ended. Sign in to continue.");
    return session.session.access_token;
  },[supabase]);

  const load=useCallback(async()=>{
    const read=refreshGate.current.startCoalescedRead();
    if(read===null)return;
    try {
      const token=await authToken();
      const headers={Authorization:"Bearer "+token};
      const response=await fetch("/api/khpos/ops/presence/"+organisationId,{headers,cache:"no-store"});
      const body=await response.json() as {ok?:boolean;workspace?:KhposPresenceWorkspace;error?:string};
      if(!response.ok||!body.ok||!body.workspace) throw new Error(body.error??"Attendance could not be loaded.");
      if(!refreshGate.current.canApplyRead(read))return;
      setData(body.workspace);
      setNeedsStatusCheck(false);
      setCampusId(v=>v||body.workspace?.staff?.campusId||body.workspace?.campuses[0]?.id||"");
      if(refreshGate.current.canApplyRead(read))setError("");
    } catch(e){if(refreshGate.current.canApplyRead(read))setError(e instanceof Error?e.message:"Unable to load attendance.");}
    finally { refreshGate.current.finishRead(read); }
  },[authToken,organisationId]);

  // School attendance and leadership history do not use teaching assignments.
  // Fetch them only for timetable, tests or HQLS; keep attendance usable even
  // if the separate academic workspace is slow or unavailable.
  const needsAcademic = needsTeachingAssignments(tab, Boolean(data?.pilotEnabled));
  useEffect(() => {
    if (!needsAcademic) return;
    const controller = new AbortController();
    async function loadAcademic() {
      try {
        const token = await authToken();
        if (controller.signal.aborted) return;
        const response = await fetch("/api/khpos/ops/academic-delivery/"+organisationId,{
          headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal,
        });
        const body = await response.json() as {ok?:boolean; academic?:KhposOpsAcademicDeliveryWorkspace;error?:string};
        if (!controller.signal.aborted && (response.status===401 || response.status===403)) setAcademicSnapshot(null);
        if(!response.ok || !body.academic) throw new Error(body.error || "Teaching assignments could not be loaded.");
        if (!controller.signal.aborted) {setAcademicSnapshot({school:organisationId,workspace:body.academic});setAcademicError("");}
      } catch(error) {
        if (!controller.signal.aborted) setAcademicError(error instanceof Error?error.message:"Teaching assignments could not be loaded.");
      }
    }
    void loadAcademic();
    return () => controller.abort();
  },[needsAcademic,data,academicRetry,authToken,organisationId]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams(window.location.search);
      const selected = query.get("tab");
      if (selected === "leaders" && query.get("review") === "missed-checkouts") setCorrectionCategory("missed");
      if (selected === "day" || selected === "exams" || selected === "lessons" || selected === "hqls" || selected === "leaders") setTab(selected);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!data || tab !== "lessons") return;
    const selected = new URLSearchParams(window.location.search).get("period");
    if (!selected || !/^[0-9a-f-]{36}$/i.test(selected)) return;
    const timer = window.setTimeout(() => document.getElementById("class-" + selected)?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    return () => window.clearTimeout(timer);
  }, [data, tab]);
  useEffect(() => {
    if (tab !== "leaders" || correctionCategory !== "missed" || !data?.pilotEnabled) return;
    const frame = requestAnimationFrame(() => focusActionDestination(document.getElementById("attendance-corrections")));
    return () => cancelAnimationFrame(frame);
  }, [tab, correctionCategory, data?.pilotEnabled]);
  useEffect(()=>{
    let active=true;
    void Promise.resolve().then(()=>{if(active)void load();});
    return ()=>{active=false;};
  },[load]);

  useEffect(()=>{
    let lastFocus=0;
    const refresh=()=>{
      if(document.visibilityState!=="visible")return;
      const now=Date.now();
      if(now-lastFocus<2000)return;
      lastFocus=now;
      void load();
    };
    const visible=()=>{if(document.visibilityState==="visible")refresh();};
    const activity=(event:Event)=>{if(event instanceof CustomEvent&&event.detail?.organisationId===organisationId&&document.visibilityState==="visible")void load();};
    window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",visible);window.addEventListener(KHPOS_ACTIVITY_CHANGED,activity);
    return()=>{window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",visible);window.removeEventListener(KHPOS_ACTIVITY_CHANGED,activity);};
  },[load,organisationId]);

  async function act(mode:string,payload:Record<string,unknown>={},label="Action saved") {
    if(needsStatusCheck&&isSchoolAttendance(mode))return false;
    if(!refreshGate.current.beginWrite())return false;
    setBusy(mode);setError("");setNotice("");
    try{
      if(mode==="school_in"||mode==="school_out") {
        setNotice("Getting your location for this attendance action…");
        const location=await locationCapture.capture(locationNote);
        if(!location){setNotice("");return false;}
        payload={...payload,location};setNotice("");
      }
      const token=await authToken();
      const url="/api/khpos/ops/presence/"+organisationId;
      const init:RequestInit={
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({mode,...payload})
      };
      const body:AttendanceWriteResponse=isSchoolAttendance(mode)
        ? await saveSchoolAttendance({url,init,mode,before:data,campus:mode==="school_in"?campusId:undefined})
        : await fetch(url,init).then(async response=>{
          const value=await response.json() as AttendanceWriteResponse;
          if(!response.ok)throw new Error(value.error??"The request could not be completed.");
          return value;
        });
      if(!body.ok)throw new Error(body.error??"The request could not be completed.");
      if(body.workspace)setData(body.workspace);
      setAttendanceRevision(v=>v+1);
      setNotice(body.checkInNotice ?? (body.alreadyRecorded ? (mode === "class_out" ? "Class check-out was already recorded." : "Class check-in was already recorded.") : label));
      announceKhposActivityChanged(organisationId);
      return true;
    }catch(e){
      if(e instanceof AttendanceSaveUnconfirmed){
        if(e.workspace)setData(e.workspace);
        setNeedsStatusCheck(true);
      }
      setError(e instanceof Error?e.message:"Unable to complete action.");
    }
    finally{refreshGate.current.finishWrite();setBusy("");}
    return false;
  }

  async function saveRubric(){
    const domains:KhposHqlsDomain[]=HQLS.filter(d=>ratings[d.code]?.score).map(d=>({
      code:d.code,score:Number(ratings[d.code].score),evidence:ratings[d.code].evidence.trim(),
      automaticFailure:!!ratings[d.code].automaticFailure
    }));
    if(!hqlsStream){setError("Choose the class being observed.");return;}
    if(hqlsMode==="full"&&domains.length!==HQLS.length){setError("A full observation requires six stage scores and the separate teacher-role score.");return;}
    if(domains.length===0){setError("Score at least one observed domain.");return;}
    if(domains.some(d=>d.evidence.length<12)){setError("Write specific observed evidence for every scored domain (at least 12 characters).");return;}
    if(strengths.trim().length<8){setError("Record the instructional strengths observed.");return;}
    if(!requestKey.current) requestKey.current=crypto.randomUUID();
    const saved=await act("hqls_create",{
      streamId:hqlsStream,classSessionId:hqlsSession||null,observationMode:hqlsMode,rubricVersion:"KAEC-HQLS-CLASSROOM-v2",requestKey:requestKey.current,domains,strengths:strengths.trim(),
      improvement:improvement.trim(),coachingAction:coachingAction.trim(),coachingDue
    },"HQLS observation saved. Coaching work is assigned in Today when required.");
    if(saved){
      requestKey.current=null;
      setRatings({});setStrengths("");setImprovement("");setCoachingAction("");setCoachingDue("");
    }
    // Failed submissions retain the draft and idempotency key.
  }

  const localDay=data?.localDay??"";
  const openClass = data ? openClassToday(data) : undefined;
  function finishPreviousClass(periodId: string) {
    setTab("lessons");
    setTimetableCampus("");
    setLessonDay("");
    setLessonQuery("");
    requestAnimationFrame(() => focusActionDestination(document.getElementById("class-" + periodId)));
  }
  const missedCheckouts = data ? missedClassCheckouts(data) : [];
  const defaultStart=localDay ? (()=>{const date=new Date(localDay+"T12:00:00Z");date.setUTCDate(date.getUTCDate()-29);return date.toISOString().slice(0,10);})() : "";
  const selectedFrom=historyFrom||defaultStart;
  const selectedTo=historyTo||localDay;
  const currentHistoryFilter=historyFilters[historyCategory];
  useEffect(()=>{
    if (tab!=="leaders"||!localDay||!selectedFrom||!selectedTo) return;
    let cancelled=false;
    async function loadHistory(){
      setHistoryBusy(true);setHistoryError("");
      try{
        const token=await authToken();
        const params=new URLSearchParams({
          history:"1",from:selectedFrom,to:selectedTo,category:historyCategory,
          search:currentHistoryFilter.query.trim(),sort:currentHistoryFilter.sort,
          page:String(currentHistoryFilter.page),pageSize:String(historyPageSize)
        });
        const response=await fetch("/api/khpos/ops/presence/"+organisationId+"?"+params,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
        const body=await response.json() as {ok?:boolean;history?:KhposPresenceHistory & {
          category:HistoryCategory;search:string;sort:HistorySort;total:number
        };error?:string};
        if(!response.ok||!body.ok||!body.history)throw new Error(body.error??"Attendance history is unavailable.");
        if(!cancelled)setPresenceHistory(body.history);
      }catch(e){if(!cancelled){setPresenceHistory(null);setHistoryError(e instanceof Error?e.message:"Cannot load attendance history.");}}
      finally{if(!cancelled)setHistoryBusy(false);}
    }
    const timer=window.setTimeout(()=>void loadHistory(),currentHistoryFilter.query.trim()?250:0);
    return ()=>{cancelled=true;window.clearTimeout(timer);};
  },[tab,localDay,selectedFrom,selectedTo,historyCategory,currentHistoryFilter.page,currentHistoryFilter.query,currentHistoryFilter.sort,historyPageSize,organisationId,authToken,attendanceRevision]);

  const canManage=Boolean(data?.canManage);
  const roleStreams=(academic?.streams??[]).filter(s=>["approved","active"].includes(s.status));
  const sectionalScheduleIds = data?.sectionalScheduleStreamIds ?? [];
  const lessonIds = new Set(data?.lessonScheduleStreamIds ??
    (canManage ? roleStreams.map(stream => stream.id) : sectionalScheduleIds));
  const assessmentIds = new Set(data?.assessmentScheduleStreamIds ??
    (academic?.canPlan ? roleStreams.map(stream => stream.id) : sectionalScheduleIds));
  // Ordinary learner timetable publication accepts operationally prepared lessons; assessment keeps its separate scope.
  const canPublishTimetable = lessonIds.size > 0 || assessmentIds.size > 0;
  const observationIds = new Set(data?.observationStreamIds ??
    (academic?.canMonitor || academic?.canPlan ? roleStreams.filter(stream => !stream.isTeacher).map(stream => stream.id) : []));
  const lessonStreams = (academic?.streams??[]).filter(stream => lessonIds.has(stream.id) && (["approved","active"].includes(stream.status) || (stream.status==="draft" && stream.schedulePrepared)));
  const assessmentStreams = roleStreams.filter(stream => assessmentIds.has(stream.id));
  const observationStreams = roleStreams.filter(stream => observationIds.has(stream.id));
  const canObserve = observationStreams.length > 0;
  const todays=(data?.periods??[])
    .filter(p=>data && p.teacherUserId===data.userId && possibleToday(data.localDay,p.weekday) &&
      (p.session || scheduledPeriodToday(data,p)))
    .sort((a,b)=>a.start.localeCompare(b.start));
  const observed=(data?.observations??[]);
  const canSchedule=canManage || lessonIds.size > 0;
  const scheduleConflicts=canSchedule?findScheduleCollisions(data?.periods??[]):[];
  const confirmedClashes=scheduleConflicts.filter(c=>c.severity==="conflict");
  const overlapsToReview=scheduleConflicts.filter(c=>c.severity==="review");
  const own=(data?.periods??[])
    .filter(p=>(p.termActive || p.id===openClass?.id) && (!timetableCampus || p.campusId===timetableCampus))
    .filter(p=>!lessonDay || p.weekday===Number(lessonDay))
    .filter(p=>[p.class,p.subject,p.teacher,p.room??"",p.teachingGroupLabel??"",p.parallelBlockLabel??"",WEEKDAYS[p.weekday]].join(" ").toLowerCase().includes(lessonQuery.trim().toLowerCase()))
    .sort((a,b)=>a.weekday-b.weekday || a.start.localeCompare(b.start));
  const activeHistory=presenceHistory?.category===historyCategory &&
    presenceHistory.page===currentHistoryFilter.page && presenceHistory.pageSize===historyPageSize &&
    presenceHistory.search===currentHistoryFilter.query.trim().toLowerCase() &&
    presenceHistory.sort===currentHistoryFilter.sort && presenceHistory.from===selectedFrom &&
    presenceHistory.to===selectedTo ? presenceHistory : null;
  const schoolRows=(activeHistory?.schoolRecords??[]).filter(d=>!exceptionsOnly||needsLocationReview(d.checkInLocation)||needsLocationReview(d.checkOutLocation));
  const classRows=activeHistory?.classRecords??[];
  return <div className="min-h-screen bg-slate-50 px-4 py-7 sm:px-7">
    {locationCapture.dialog}
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="khpos-hero rounded-3xl bg-slate-900 px-5 py-6 text-white sm:px-7">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300"><BookOpenCheck className="size-4"/> SCHOOL ATTENDANCE & LESSONS</div>
        <h1 className="text-2xl font-black sm:text-4xl">My school day</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-200">Record when you arrive at school, when each class starts and finishes, and when you leave school. Keep class teaching records separate from your school attendance. Lesson observations are recorded separately.</p>
        <p className="mt-2 text-xs text-slate-300">Recorded using Nigerian local school time (Africa/Lagos). Staff attendance and subject lesson delivery are separate records.</p>
      </div>
      <ActionFeedback busy={Boolean(busy)} error={error} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      {needsStatusCheck && <button type="button" disabled={Boolean(busy)} onClick={()=>void load()}
        className="min-h-11 rounded-lg border px-4 py-2 text-sm font-bold">Check attendance status</button>}
      {!data&&!error&&<LoadingScreen />}
      {data&&<>
        {!data.pilotEnabled&&<section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="text-xl font-black text-amber-950">School attendance and lessons — ready to activate</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">The new tools are available to every KHP-OS school. School attendance, lesson check-ins and HQLS observations stay inactive at this school until the school owner enables them. Existing school records are not changed.</p>
          {data.canEnablePilot?<button type="button" disabled={Boolean(busy)}
            className="mt-4 rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-50"
            onClick={()=>{if(window.confirm("Enable school attendance, scheduled lesson check-ins and HQLS observation tools for this school? Existing records will remain unchanged."))void act("pilot_enable",{enabled:true},"School attendance and teaching pilot activated.");}}>
            Enable for this school</button>
            :<p className="mt-3 text-sm font-semibold text-amber-900">Ask your school owner to activate these tools for your school.</p>}
        </section>}
        {data.pilotEnabled&&data.canEnablePilot&&<div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <span className="text-sm font-semibold text-emerald-900">School attendance and lessons are enabled.</span>
          <button type="button" disabled={Boolean(busy)}
            className="text-xs font-bold text-emerald-900 underline disabled:opacity-50"
            onClick={()=>{if(window.confirm("Pause new school attendance, class check-ins and HQLS observations for your school? Existing records stay saved."))void act("pilot_enable",{enabled:false},"New attendance and teaching activity paused.");}}>Pause pilot</button>
        </div>}
        {data.pilotEnabled&&<>
        <div className="khpos-interface-card flex flex-wrap gap-2 p-3 sm:p-4" role="tablist" aria-label="Teaching attendance sections">
          {([["day","School attendance",School],["lessons","Timetable",CalendarClock],["exams","Tests & exams",CalendarClock],["hqls","HQLS observation",ClipboardCheck],["leaders","Leadership overview",UsersRound]] as const)
          .filter(([id])=>id!=="leaders" || data.teamPresence.length>0 || canManage || data.canEnableHqls)
          .map(([id,title,Icon])=><button key={id} type="button" role="tab" aria-selected={tab===id}
            onClick={()=>{setTab(id);setError("");setNotice("");focusActionDestination(document.getElementById("teaching-attendance-content"));}}
            className={"inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition "+(tab===id?"border-brand-700 bg-brand-700 text-white shadow-sm":"border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50")}>
            <Icon className="size-4"/>{title}</button>)}
        </div>
        <div id="teaching-attendance-content" tabIndex={-1} />
        {tab==="day"&&<div className="grid gap-4 lg:grid-cols-2">
          <section className={box}>
            <h2 className="mb-2 text-xl font-black text-slate-900">Your school arrival and departure</h2>
            <p className="mb-4 text-sm text-slate-600">Arrival and departure save server time and request one location reading, with your permission. Your supervisors can view the coordinates and accuracy. No background tracking. If GPS fails, explain why and still record attendance. Your classes are recorded separately.</p>
            {!data.staff?<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">An active staff identity is needed. Ask your school leader to complete Staff onboarding.</p>
            :<div className="space-y-3">
              <p className="text-sm"><b>Staff member:</b> {data.staff.name}</p>
              <p className="text-sm"><b>School day:</b> {data.localDay}</p>
              {!attendanceReminderDay(data,data.staff.campusId) && !data.todayPresence &&
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">No scheduled attendance today. Reminders are paused. Record attendance here only if you are actually at school for authorised work.</p>}
              {!!data.previousOpenSchoolAttendance?.length&&<div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-slate-900"><h3 className="font-bold">Finish previous school attendance</h3><p className="text-sm">Report your actual departure. This is an auditable correction, not a verified GPS check-out. Complete any unfinished class with your school leader first.</p>{data.previousOpenSchoolAttendance.map(previous=><form key={previous.id} className="space-y-2 rounded-lg border p-3" onSubmit={event=>{event.preventDefault();const values=new FormData(event.currentTarget);void act("school_previous_out",{presenceId:previous.id,departureTime:values.get("departureTime"),reason:values.get("reason"),confirmed:values.has("confirmed")},"Previous school attendance closed with your self-reported departure.");}}><p className="font-bold">{previous.date} · Arrival {dateTime(previous.in)}</p><label className="block text-sm font-semibold">Actual departure time<input name="departureTime" type="time" required className={field}/></label><label className="block text-sm font-semibold">Why did you miss check-out?<textarea name="reason" minLength={15} maxLength={500} required className={field}/></label><label className="flex gap-2 text-sm"><input type="checkbox" name="confirmed" required/>I confirm this is my actual departure time.</label><button disabled={Boolean(busy)} className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-50">Close previous school day</button></form>)}</div>}
              {data.todayPresence?<>
                <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><b>School check-in recorded:</b> {dateTime(data.todayPresence.in)}<br/><b>School check-out recorded:</b> {dateTime(data.todayPresence.out)}{data.todayPresence.administrativelyClosed?" (administratively closed)":""}</p>
                <AttendanceLocationEvidence location={data.todayPresence.checkInLocation} label="Arrival location"/>
                {data.todayPresence.out&&<AttendanceLocationEvidence location={data.todayPresence.checkOutLocation} label="Departure location"/>}
                {!data.todayPresence.out&&(openClass ? <div>
                  <p className="text-sm text-slate-700">Finish {openClass.subject} · {openClass.class} before leaving school.</p>
                  <button type="button" className="mt-2 rounded-lg border px-4 py-2 text-sm font-bold"
                    onClick={() => finishPreviousClass(openClass.id)}>Finish previous class</button>
                </div> : <button disabled={Boolean(busy)||needsStatusCheck} onClick={()=>void act("school_out",{},"School check-out recorded.")} className="w-full rounded-xl bg-slate-900 px-4 py-3 font-bold text-white disabled:opacity-50">Record School Check-out</button>)}
              </>:<>
                <label className="block text-sm font-bold text-slate-800" htmlFor="schoolCampus">Campus</label>
                <select id="schoolCampus" className={field} value={campusId} onChange={e=>setCampusId(e.target.value)}>
                  {data.campuses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button disabled={!campusId||Boolean(busy)||needsStatusCheck||Boolean(data.previousOpenSchoolAttendance?.length)} onClick={()=>void act("school_in",{campusId},"School check-in recorded.")}
                  className="w-full rounded-xl bg-brand-700 px-4 py-3 font-bold text-white disabled:opacity-50">Record School Check-in</button>
              </>}
            </div>}
            {locationCapture.help}
            {data.staff && <details className="mt-4 border-t border-slate-200 pt-3 text-sm">
              <summary className="cursor-pointer font-semibold text-brand-700">Add a location note (optional)</summary>
              <label className="mt-2 block text-sm font-bold">Location explanation, for example an off-site duty
                <input maxLength={500} className={field+" mt-1 !text-base"} value={locationNote} onChange={e=>setLocationNote(e.target.value)}/>
              </label>
            </details>}
          </section>
          <section className={box}>
            <h2 className="mb-2 text-xl font-black text-slate-900">Today&apos;s classes</h2>
            <p className="mb-3 text-sm text-slate-600">Your assigned lessons, in start-time order.</p>
            {todays.length===0?<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">You have no lessons scheduled today.</p>
              :<div className="space-y-2">{todays.map(p=><div key={p.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <b>{p.subject} · {p.class}</b><p>{p.start}–{p.end} · {p.room||"Room not set"}</p>
                <p className="text-xs text-slate-500">{p.teacher} · {p.session?.out?"Reported":p.session?"In progress":"Not checked in"}</p>
              </div>)}</div>}
            <button className="mt-4 rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold text-slate-800" onClick={()=>{setTab("lessons");focusActionDestination(document.getElementById("teaching-attendance-content"));}}>Open timetable</button>
          </section>
        </div>}

        {tab==="day"&&data.staff&&<TeacherAttendanceHistory key={data.localDay.slice(0,7)} today={data.localDay} organisationId={organisationId} refresh={attendanceRevision}/>}

        {needsAcademic && !academic && !academicError && <p role="status" className="rounded-xl border border-slate-200 bg-white p-3 text-sm">Attendance is ready. Teaching assignments are still being retrieved.</p>}
        {needsAcademic && academicError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Teaching assignments: {academicError} <button type="button" className="font-bold underline" onClick={()=>setAcademicRetry(value=>value+1)}>Retry</button></div>}
        {tab==="lessons"&&<div className="space-y-4">
          {canSchedule&&<TimetableRollover school={organisationId} onCopied={()=>void load()}/>}
          {canSchedule&&data.periods.some(p=>!p.termActive&&p.termStartDate&&p.termStartDate>data.localDay)&&<details className={box}><summary className="cursor-pointer text-sm font-bold text-brand-700">Preview upcoming term timetable (not active)</summary><WeeklyTimetableTable periods={data.periods.filter(p=>!p.termActive&&p.termStartDate&&p.termStartDate>data.localDay)} campuses={data.campuses}/></details>}
          {canPublishTimetable && <section className={box} aria-label="Weekly timetable publishing">
            <h2 className="text-xl font-black text-slate-900">Publish weekly timetable</h2>
            {data.campuses.length > 1 && <label className="mt-3 block text-sm font-bold">Campus
              <select className={field} value={timetableCampus} onChange={event=>setTimetableCampus(event.target.value)}>
                <option value="">All campuses I can publish for</option>
                {data.campuses.map(campus=><option key={campus.id} value={campus.id}>{campus.name}</option>)}
              </select>
            </label>}
            <PublishLearnerSchedule school={organisationId} selection={{ kind: "lesson", campus: timetableCampus || null }} disabled={Boolean(busy)} />
          </section>}
          {canSchedule&&scheduleConflicts.length>0&&<section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-label="Timetable conflict and group review">
            <h2 className="text-lg font-black text-amber-950">Timetable checks</h2>
            <p className="text-sm text-amber-900">
              <strong>{confirmedClashes.length} confirmed conflict{confirmedClashes.length===1?"":"s"}</strong> ·
              <strong> {overlapsToReview.length} overlap{overlapsToReview.length===1?"":"s"} needing review</strong>
            </p>
            <p className="text-xs leading-5 text-amber-900">
              Parallel teaching is permitted for different learner groups. Open each affected lesson below
              and set its teaching group. For matching parallel blocks, authorised academic leaders must confirm
              that the groups contain different learners. No assignment or historic record is changed automatically.
            </p>
            {confirmedClashes.length>0&&<div>
              <h3 className="text-sm font-black text-rose-900">Resolve these clashes</h3>
              <ol className="mt-2 space-y-2">{confirmedClashes.map(item=><li key={item.id}
                className="rounded-xl border border-rose-100 bg-white p-3 text-sm text-slate-900">
                <span className="font-bold text-rose-800">{WEEKDAYS[item.day]} · {item.kind==="teacher"?"Teacher":item.kind==="room"?"Room":"Learner"} conflict</span>
                <p className="mt-1">{item.detail}</p>
              </li>)}</ol>
            </div>}
            {overlapsToReview.length>0&&<div>
              <h3 className="text-sm font-black text-amber-950">Confirm teaching groups</h3>
              <ol className="mt-2 space-y-2">{overlapsToReview.map(item=><li key={item.id}
                className="rounded-xl border border-amber-100 bg-white p-3 text-sm text-slate-900">
                <span className="font-bold text-amber-800">{WEEKDAYS[item.day]} · Group classification needed</span>
                <p className="mt-1">{item.detail}</p>
              </li>)}</ol>
            </div>}
          </section>}

          {(canManage || lessonStreams.length > 0)&&<details className={box}>
            <summary className="cursor-pointer text-xl font-black text-slate-900">Add a weekly lesson</summary>
            <p className="my-2 text-sm text-slate-600">Choose the teaching assignment, day and time. KHP-OS checks for overlaps.</p>
            <form onSubmit={event=>{
              event.preventDefault();
              const form=new FormData(event.currentTarget);
              void act("period_add",{
                streamId:scheduleStream,weekday:Number(weekday),start,end,room,
                ...getTeachingGroupFields(form),
              },"Weekly class period added.");
            }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><label className="text-xs font-bold">Class, subject and teacher</label><select className={field} value={scheduleStream} onChange={e=>setScheduleStream(e.target.value)}>
                  <option value="">Choose a prepared or approved teaching assignment</option>{lessonStreams.map(s=><option key={s.id} value={s.id}>{s.classLabel} · {s.subjectLabel} · {s.teacherDisplay}</option>)}
                </select></div>
                <div><label className="text-xs font-bold">Weekday</label><select className={field} value={weekday} onChange={e=>setWeekday(e.target.value)}>{WEEKDAYS.slice(1).map((d,i)=><option value={i+1} key={d}>{d}</option>)}</select></div>
                <div><label className="text-xs font-bold">Room (optional)</label><input className={field} maxLength={100} value={room} onChange={e=>setRoom(e.target.value)}/></div>
                <div><label className="text-xs font-bold">Start</label><input type="time" className={field} value={start} onChange={e=>setStart(e.target.value)}/></div>
                <div><label className="text-xs font-bold">End</label><input type="time" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></div>
                <TeachingGroupFields key={scheduleStream+weekday+start+end} isNew />
              </div>
              <button type="submit" disabled={!scheduleStream||Boolean(busy)} className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save lesson</button>
            </form>
            {lessonStreams.length===0&&<Link className="mt-3 block text-sm font-bold text-brand-700 underline" href={"/khpos/"+organisationId+"/academic-delivery"}>Set up a teaching assignment</Link>}
          </details>}
          <section className={box}>
            <h2 className="text-xl font-black text-slate-900">Weekly timetable</h2>
            {week && <p className="text-sm">Week of {week.from} to {week.to}</p>}
            {weekError && <p role="alert" className="text-sm text-red-800">{weekError}</p>}
            {!canPublishTimetable && data.campuses.length > 1 && <label className="mt-3 block text-sm font-bold">Campus
              <select className={field} value={timetableCampus} onChange={event=>setTimetableCampus(event.target.value)}>
                <option value="">All campuses I can view</option>
                {data.campuses.map(campus=><option key={campus.id} value={campus.id}>{campus.name}</option>)}
              </select>
            </label>}
            <p className="my-2 text-sm text-slate-600">A class check-in is available from 30 minutes before the lesson starts until 30 minutes after it finishes. The assigned teacher must record the actual start time. After teaching, record the class check-out and what happened. Finish an open class before checking out of school.</p>
            {own.length===0?<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No period has been entered for the current term. An authorised school or academic lead should add the schedule below. <Link href={"/khpos/"+organisationId+"/academic-delivery"} className="font-bold underline">Open Academic Delivery</Link>.</p>:null}
            <label className="mt-4 block text-sm font-semibold text-slate-700">Day
              <select className={field} value={lessonDay} onChange={e=>setLessonDay(e.target.value)}>
                <option value="">All days</option>
                {WEEKDAYS.slice(1).map((day,index)=><option key={day} value={index+1}>{day}</option>)}
              </select>
            </label>
            <label className="mt-4 block text-sm font-semibold text-slate-700">Find a scheduled class
              <input type="search" className={field} placeholder="Search class, teacher, subject or room" value={lessonQuery} onChange={e=>setLessonQuery(e.target.value)}/>
            </label>
            <details className="mt-4 rounded-xl border border-slate-200 p-4">
              <summary className="cursor-pointer text-sm font-bold text-brand-700">View timetable as a table</summary>
              <WeeklyTimetableTable periods={own} campuses={data.campuses} />
            </details>
            {week&&<p className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-950">
            Showing attendance status for <strong>{schoolDayLabel(week.from)} – {schoolDayLabel(week.to)}</strong>.
            Weekly teaching slots remain scheduled across weeks. A break label here describes that dated lesson occurrence, not the whole recurring timetable.
          </p>}
          <div className="mt-3 space-y-3">
              {own.map(p=>{
                const currentStream = lessonStreams.find(stream => stream.id === p.streamId);
                const today=possibleToday(data.localDay,p.weekday);
                const mine=p.teacherUserId===data.userId;
                const lessonDate = week ? new Date(Date.parse(week.from+"T12:00:00Z") + (p.weekday-1)*86400000).toISOString().slice(0,10) : null;
                const periodRecords = week?.records.filter(record => record.periodId === p.id) ?? [];
                const attendance = today ? p.session : periodRecords.find(record => record.date === lessonDate);
                const calendarBreak = (lessonDate || today)
                  ? calendarPauseForDay(data,p.campusId,lessonDate ?? data.localDay,true)
                  : null;
                const occurrence = lessonDate ?? (today ? data.localDay : null);
                const outsideTerm = Boolean(occurrence && (
                  (p.termStartDate && occurrence < p.termStartDate) ||
                  (p.termEndDate && occurrence > p.termEndDate)
                ));
                const paused = Boolean(calendarBreak) || outsideTerm || (today && !scheduledPeriodToday(data,p));
                const breakEnded = Boolean(calendarBreak && calendarBreak.end_day < data.localDay);
                const nextSlot = p.termActive && breakEnded ? nextRegularLessonDay(data.localDay,p.weekday) : null;
                const breakName = calendarBreak?.title?.trim() || "School calendar break";
                const passed = lessonDate !== null && (lessonDate < data.localDay || (today && attendanceNow > Date.parse(lessonDate+"T"+p.end+":00+01:00") + 1800000));
                return <div key={p.id} id={"class-" + p.id} tabIndex={-1} className="scroll-mt-6 rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><h3 className="font-black text-slate-900">{p.subject} · {p.class}</h3>
                      <p className="text-sm text-slate-600">{WEEKDAYS[p.weekday]} {p.start}–{p.end} · {p.room||"Room not set"}</p>
                      <p className="text-xs text-slate-500">{p.teacher}</p>
                       <p className="mt-1 text-xs font-semibold text-indigo-800">Group: {p.teachingGroupKind==="whole_class"?"Whole class":p.teachingGroupLabel||"Not classified"}{p.parallelBlockLabel?` · Parallel block: ${p.parallelBlockLabel}`:""}{p.parallelVerified?" · Verified":""}</p></div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{attendance?.administrativelyClosed?"Closed by leader":attendance?.out?"Check-out recorded":attendance?"In progress":paused?(calendarBreak ? (breakEnded?`${breakName} · ended ${schoolDayLabel(calendarBreak.end_day)}`:`${breakName} · paused for this date`) : "No scheduled lesson on this date"):passed?"No check-in recorded":today?"Today":"Scheduled"}</span>
                  </div>
                  {nextSlot&&<p className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs font-semibold text-emerald-950">
                    The break has ended. Next regular class slot: {schoolDayLabel(nextSlot)}, {p.start}–{p.end}.
                    This is a recurring timetable slot, subject to any newly published school-calendar changes.
                  </p>}
                  {today&&mine&&scheduledPeriodToday(data,p)&&!paused&&!p.session&&(openClass ?
                    <div className="mt-3">
                      <p className="text-sm text-slate-700">Finish {openClass.subject} · {openClass.class} before starting this class.</p>
                      <button type="button" className="mt-2 rounded-lg border px-4 py-2 text-sm font-bold"
                        onClick={() => finishPreviousClass(openClass.id)}>Finish previous class</button>
                    </div> : <button disabled={Boolean(busy)||!data.todayPresence||Boolean(data.todayPresence.out)}
                    className="mt-3 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    onClick={()=>void act("class_in",{periodId:p.id},"Class check-in recorded.")}>Record Class Check-in — Start class</button>)}
                  {today&&mine&&p.session&&!p.session.out&&<div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div><label className="text-xs font-bold">What happened in this class?</label>
                      <select className={field} value={lessonOutcome[p.id]||"completed"} onChange={e=>setLessonOutcome(old=>({...old,[p.id]:e.target.value}))}>
                        <option value="completed">Completed as planned</option><option value="partial">Partially completed</option><option value="not_held">Could not hold</option>
                      </select></div>
                    <div><label className="text-xs font-bold">What topic did you teach?</label>
                      <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Topic or learning focus</span><input className={field} value={lessonTopics[p.id]||""} maxLength={200} onChange={e=>setLessonTopics(old=>({...old,[p.id]:e.target.value}))} placeholder="Topic or learning focus"/></label></div>
                    <div className="sm:col-span-2"><label className="text-xs font-bold">Anything still to finish? (optional)</label>
                      <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>What needs attention?</span><textarea className={field} rows={2} maxLength={1000} value={lessonNotes[p.id]||""} onChange={e=>setLessonNotes(old=>({...old,[p.id]:e.target.value}))} placeholder="What needs attention?"/></label></div>
                    <button disabled={Boolean(busy)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                      onClick={()=>void act("class_out",{periodId:p.id,outcome:lessonOutcome[p.id]||"completed",topic:lessonTopics[p.id]||"",followUp:lessonNotes[p.id]||""},"Lesson checkout saved.")}>Record Class Check-out — Finish class</button>
                  </div>}
                  {!today && attendance && <p className="mt-2 text-sm">Check-in {dateTime(attendance.in)} · Check-out {dateTime(attendance.out)} · {attendance.outcome || "No outcome recorded"}</p>}
                  {periodRecords.filter(record => record.date !== lessonDate).map(record => (
                    <p key={record.date} className="mt-2 text-sm text-slate-600">
                      Earlier occurrence on {record.date} · Check-in {dateTime(record.in)} · Check-out {dateTime(record.out)}
                    </p>
                  ))}
                  {p.session&&<p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 className="mr-1 inline size-4"/> Class check-in: {dateTime(p.session.in)}<br/>Class check-out: {dateTime(p.session.out)} {p.session.administrativelyClosed?"(administratively closed)":""}<br/>Outcome: {p.session.outcome||"In progress"} · {p.session.topic||"No topic recorded"}</p>}
                  {currentStream && (
                    <div className="mt-3">
                      <button type="button" disabled={Boolean(busy)} aria-expanded={editingPeriod === p.id}
                        className="text-sm font-bold text-brand-700" onClick={() => setEditingPeriod(editingPeriod === p.id ? "" : p.id)}>
                        {editingPeriod === p.id ? "Cancel edit" : "Edit weekly lesson"}
                      </button>
                      {editingPeriod === p.id && <form {...actionDestination} className="mt-2 grid gap-2 sm:grid-cols-2" onSubmit={async event => {
                        event.preventDefault();
                        const form = new FormData(event.currentTarget);
                        const saved = await act("period_edit", {
                          periodId: p.id, streamId: form.get("streamId"), weekday: Number(form.get("weekday")),
                          start: form.get("start"), end: form.get("end"), room: form.get("room"),
                           ...getTeachingGroupFields(form),
                        }, "Weekly lesson updated.");
                        if (saved) setEditingPeriod("");
                      }}>
                        <label className="sm:col-span-2">Subject, class and teacher
                          <select className={field} name="streamId" defaultValue={p.streamId} required>
                            {lessonStreams.filter(stream => stream.campusId === p.campusId &&
                              stream.termId === currentStream.termId
                            ).map(stream => <option key={stream.id} value={stream.id}>
                              {stream.subjectLabel} · {stream.classLabel}{stream.sectionLabel ? " · " + stream.sectionLabel : ""} · {stream.teacherDisplay}
                            </option>)}
                          </select>
                        </label>
                        <label>Weekday<select className={field} name="weekday" defaultValue={p.weekday}>
                          {WEEKDAYS.slice(1).map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
                        </select></label>
                        <label>Room (optional)<input className={field} name="room" maxLength={100} defaultValue={p.room ?? ""} /></label>
                        <label>Start<input className={field} name="start" type="time" required defaultValue={p.start} /></label>
                        <label>End<input className={field} name="end" type="time" required defaultValue={p.end} /></label>
                        <TeachingGroupFields key={p.id} initial={p} />
                        <button type="submit" disabled={Boolean(busy)} className="rounded-lg bg-brand-700 px-4 py-2 font-bold text-white">Save changes</button>
                      </form>}
                    </div>
                  )}
                  {!mine&&canManage&&<button className="mt-3 text-xs font-bold text-rose-700 underline" disabled={Boolean(busy)}
                    onClick={()=>{if(window.confirm("Disable this scheduled period? Historical class records will be retained."))void act("period_disable",{periodId:p.id},"Period disabled.");}}>Disable future periods</button>}
                </div>;
              })}
            </div>
          </section>

        </div>}

        {tab==="exams" && <>
          <AssessmentTimetable school={organisationId} today={data.localDay} assignments={assessmentStreams} />
          {academic && (canManage || academic.canPlan || Boolean(academic.sectionalStreamUnitIds?.length)) && assessmentStreams.length === 0 &&
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              To schedule a test or exam, set up an approved teaching assignment for the campus or section you manage.{" "}
              <Link className="font-bold underline" href={`/khpos/${organisationId}/academic-delivery`}>Open Teaching plans</Link>
            </p>}
        </>}

        {tab==="hqls"&&<div className="space-y-4">
          <section className={box}>
            <h2 className="text-xl font-black text-slate-900">KAEC HQLS classroom observation</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Use the KAEC HQLS standards. Record what learners and the teacher actually did. Observations must be completed by a different authorised observer.</p>
            <p className="mt-2 rounded-xl bg-brand-50 p-3 text-sm font-semibold text-brand-900">Strong = 3 · Partial = 2 · Weak = 1. Six stages + teacher role: 20–21 Model; 15–19 Coaching; below 15 Retraining. Any automatic failure requires coaching regardless of total score.</p>
            {data.canEnableHqls&&<div className="mt-3 rounded-xl border border-brand-200 bg-brand-50 p-3">
              <p className="text-sm font-bold text-brand-900">School HQLS adoption: {data.hqlsEnabled?"Enabled":"Not yet enabled"}</p>
              <p className="mt-1 text-xs text-brand-800">Enable the official KAEC HQLS rubric only when this school has adopted HQLS. Generic classroom observations remain separate.</p>
              <button disabled={Boolean(busy)} className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                onClick={()=>{if(window.confirm(data.hqlsEnabled?"Disable new HQLS observations for this school? Existing records remain.":"Confirm this school formally implements HQLS?"))void act("hqls_enable",{enabled:!data.hqlsEnabled},data.hqlsEnabled?"New HQLS observations disabled.":"HQLS rubric enabled.");}}>
                {data.hqlsEnabled?"Disable new observations":"Enable HQLS rubric for this school"}
              </button>
            </div>}
            {!data.hqlsEnabled&&<p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">New HQLS observations require an authorised school leader to enable this standard. Historical records remain visible.</p>}
            {!canObserve || !data.hqlsEnabled?<p className="mt-4 rounded-xl bg-slate-100 p-3 text-sm">Only authorised instructional leaders can submit observations. Teachers can review and acknowledge their recorded observations below.</p>:<>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div><label className="text-sm font-bold">Class and teacher</label>
                  <select className={field} value={hqlsStream} onChange={e=>{setHqlsStream(e.target.value);setHqlsSession("");}}>
                    <option value="">Select a subject stream</option>
                    {observationStreams.map(s=><option key={s.id} value={s.id}>{s.classLabel} · {s.subjectLabel} · {s.teacherDisplay}</option>)}
                  </select></div>
                <div><label className="text-sm font-bold">Observation type</label>
                  <select className={field} value={hqlsMode} onChange={e=>setHqlsMode(e.target.value as "full"|"walk")}>
                    <option value="full">Full observation (6 stages + teacher role)</option>
                    <option value="walk">Quick learning walk (only seen stages)</option>
                  </select></div>
              </div>
              <div className="mt-3"><label className="text-sm font-bold">Scheduled class session (optional)</label>
                <select className={field} value={hqlsSession} onChange={e=>setHqlsSession(e.target.value)}>
                  <option value="">Observe by approved class stream only</option>
                  {data.periods.filter(p=>p.streamId===hqlsStream&&p.session).map(p=><option key={p.session!.id} value={p.session!.id}>{p.subject} · {p.class} · {p.start}–{p.end}</option>)}
                </select>
                <p className="mt-1 text-xs text-slate-500">Where available, select the actual checked-in lesson to link the observation to its class session.</p>
              </div>
              <p className="mt-2 text-xs text-slate-500">A quick learning walk does not produce a total score or model/developing/violation rating.</p>
              <div className="mt-5 space-y-4">
              {HQLS.map(d=>{
                const r=ratings[d.code]??emptyRating;
                return <div key={d.code} className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-black text-slate-900">{d.name}</h3><p className="mt-1 text-sm text-slate-600">{d.test}</p>
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={"Score "+d.name}>
                    {([["","Not observed"],["1","Weak (1)"],["2","Partial (2)"],["3","Strong (3)"]] as const).map(([score,name])=>
                      <button type="button" key={score} onClick={()=>setRatings(prev=>({...prev,[d.code]:{...(prev[d.code]??emptyRating),score}}))}
                        className={"rounded-lg border px-3 py-2 text-xs font-bold "+(r.score===score?"border-slate-900 bg-slate-900 text-white":"border-slate-300 bg-white text-slate-700")}>{name}</button>)}
                  </div>
                  {r.score&&<div className="mt-3">
                    <label className="block text-xs font-bold">Specific observed evidence (required)</label>
                    <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Describe an actual learner or teacher action you observed.</span><textarea className={field} rows={2} maxLength={1000} value={r.evidence}
                      onChange={e=>setRatings(prev=>({...prev,[d.code]:{...(prev[d.code]??emptyRating),evidence:e.target.value}}))}
                      placeholder="Describe an actual learner or teacher action you observed."/></label>
                    {d.automatic&&<label className="mt-2 flex items-start gap-2 text-sm font-semibold text-rose-900">
                      <input type="checkbox" className="mt-1" checked={r.automaticFailure}
                        onChange={e=>setRatings(prev=>({...prev,[d.code]:{...(prev[d.code]??emptyRating),automaticFailure:e.target.checked}}))}/>
                      Automatic failure observed: {d.automatic}
                    </label>}
                  </div>}
                </div>;
              })}
              </div>
              <div className="mt-4 grid gap-3">
                <div><label className="text-sm font-bold">Observed strengths (required)</label><textarea className={field} rows={2} value={strengths} maxLength={1000} onChange={e=>setStrengths(e.target.value)}/></div>
                <div><label className="text-sm font-bold">One improvement priority</label><textarea className={field} rows={2} value={improvement} maxLength={1000} onChange={e=>setImprovement(e.target.value)}/></div>
                <div><label className="text-sm font-bold">Coaching action (optional; system requires coaching for low scores/failure)</label><textarea className={field} rows={2} value={coachingAction} maxLength={800} onChange={e=>setCoachingAction(e.target.value)}/></div>
                <div><label className="text-sm font-bold">Coaching deadline (optional)</label><input type="date" className={field} value={coachingDue} onChange={e=>setCoachingDue(e.target.value)}/></div>
                <button disabled={Boolean(busy)||!hqlsStream} onClick={()=>void saveRubric()} className="rounded-xl bg-brand-700 px-4 py-3 font-bold text-white disabled:opacity-50">Save evidence-led HQLS observation</button>
              </div>
            </>}
          </section>
          <section className={box}>
            <h2 className="text-xl font-black text-slate-900">Observation history & teacher reflection</h2>
            <p className="mb-3 mt-1 text-sm text-slate-600">Required teacher reflection: <b>“At which HQLS stage were you most tempted to step in — and why?”</b></p>
            {observed.length===0?<p className="text-sm text-slate-600">No accessible HQLS observations yet.</p>:<div className="space-y-4">
              {<RecordPagination preserveDrafts items={observed} renderItem={o=><div key={o.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-black">{o.mode==="full"?"Full HQLS observation":"Quick learning walk"}</h3><span className="text-xs text-slate-500">{dateTime(o.observedAt)}</span></div>
                <p className="mt-1 text-sm text-slate-600">{o.total===null?"No total score":o.total+"/"+(o.rubricVersion==="KAEC-HQLS-CLASSROOM-v2"?21:24)+" · "+(o.band??"")} {o.automaticFailure?"· Automatic failure (coaching required)":""}</p>
                <p className="mt-2 text-sm"><b>Strengths:</b> {o.strengths}</p>
                {o.improvement&&<p className="mt-2 text-sm"><b>Improve:</b> {o.improvement}</p>}
                {o.coaching&&<p className="mt-2 text-sm"><b>Coaching:</b> {o.coaching}{o.due?" · Due "+o.due:""} {o.coachingWorkId&&<Link className="font-bold text-brand-700 underline" href={"/khpos/"+organisationId+"/work"}>Open Today</Link>}</p>}
                <details className="mt-2 text-sm"><summary className="cursor-pointer font-bold text-brand-700">{o.rubricVersion==="KAEC-HQLS-CLASSROOM-v2"?"View six-stage and teacher-role evidence":"View legacy eight-domain evidence"}</summary>
                  <ul className="mt-2 space-y-2">{o.domains.map(d=><li key={d.code} className="rounded-lg bg-slate-50 p-2"><b>{(o.rubricVersion==="KAEC-HQLS-CLASSROOM-v2"?HQLS:LEGACY_HQLS).find(x=>x.code===d.code)?.name??d.code}:</b> {ratingText(d.score)} {d.automaticFailure?"· Automatic failure":""}<p>{d.evidence}</p></li>)}</ul>
                </details>
                {o.acknowledgedAt?<p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><b>Teacher&apos;s reflection:</b> {o.teacherResponse}</p>:o.teacherUserId===data.userId?<><label className="mt-3 block text-xs font-bold">Teacher response</label>
                  <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Which stage tempted you to step in, and why?</span><textarea className={field} rows={2} maxLength={1500} value={responses[o.id]||""} onChange={e=>setResponses(old=>({...old,[o.id]:e.target.value}))} placeholder="Which stage tempted you to step in, and why?"/></label>
                  <button className="mt-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white" disabled={Boolean(busy)||!responses[o.id]?.trim()}
                    onClick={()=>void act("hqls_acknowledge",{observationId:o.id,teacherResponse:responses[o.id]},"Teacher reflection saved.")}>Submit teacher reflection</button>
                </>:<p className="mt-2 text-xs text-slate-500">Awaiting the observed teacher’s reflection.</p>}
              </div>} />}
            </div>}
          </section>
        </div>}
        {tab==="leaders"&&<div className="space-y-5">
          <TeacherAttendanceSettings organisationId={organisationId} />
          <TeacherAttendanceHistory key={data.localDay.slice(0,7)} today={data.localDay} organisationId={organisationId} leadership refresh={attendanceRevision}/>
          <section className={box}>
            <h2 className="text-xl font-black text-slate-900">School Day — leadership overview</h2>
            <p className="mt-2 text-sm text-slate-600">School attendance and class lesson attendance are separate events. Times below show when they were actually recorded in Nigeria (Africa/Lagos); they are not scheduled arrival or departure times.</p>
            <p className="mt-2 text-sm font-bold text-slate-800">Today: {data.localDay} · Attendance history is retained by school date.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">From date
                <input type="date" className={field} value={selectedFrom} max={selectedTo} onChange={e=>{setHistoryFrom(e.target.value);setHistoryFilters(f=>({school:{...f.school,page:0},class:{...f.class,page:0}}));setPresenceHistory(null);}} />
              </label>
              <label className="text-sm font-semibold text-slate-700">To date
                <input type="date" className={field} value={selectedTo} min={selectedFrom} max={localDay} onChange={e=>{setHistoryTo(e.target.value);setHistoryFilters(f=>({school:{...f.school,page:0},class:{...f.class,page:0}}));setPresenceHistory(null);}} />
              </label>
            </div>
            <p className="mt-2 text-xs text-slate-500">Last 30 days by default. Choose an earlier period (up to 366 days per search). Each tab has its own search, sorting and pages.</p>
            {historyError&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{historyError}</p>}
            {historyBusy&&<p role="status" className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Fetching attendance history.</p>}
            <div className="khpos-interface-card mt-4 flex flex-wrap gap-2 p-3 sm:p-4" role="tablist" aria-label="Attendance record type">
              {([["school","School sign-in records"],["class","Class sign-in records"]] as const).map(([category,label])=>
                <button key={category} type="button" role="tab" aria-selected={historyCategory===category}
                  onClick={()=>{setHistoryCategory(category);setPresenceHistory(null);setHistoryError("");}}
                  className={"min-h-11 rounded-xl border px-4 py-3 text-sm font-bold "+(historyCategory===category?"border-brand-700 bg-brand-700 text-white shadow-sm":"border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50")}>{label}</button>
              )}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold text-slate-700">Search {historyCategory==="school"?"school":"class"} records
                <input type="search" className={field} maxLength={120} value={currentHistoryFilter.query}
                  onChange={e=>{const query=e.target.value;setHistoryFilters(f=>({...f,[historyCategory]:{...f[historyCategory],query,page:0}}));setPresenceHistory(null);}}
                  placeholder={historyCategory==="school"?"Search staff or date":"Search teacher, class, subject or date"}/>
              </label>
              <label className="text-sm font-semibold text-slate-700">Sort records
                <select className={field} value={currentHistoryFilter.sort}
                  onChange={e=>{const sort=e.target.value as HistorySort;setHistoryFilters(f=>({...f,[historyCategory]:{...f[historyCategory],sort,page:0}}));setPresenceHistory(null);}}>
                  <option value="newest">Latest check-in first</option>
                  <option value="oldest">Earliest check-in first</option>
                  <option value="name">{historyCategory==="school"?"Staff":"Teacher"} name A–Z</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Records per page
                <select className={field} value={historyPageSize}
                  onChange={e=>{setHistoryPageSize(Number(e.target.value) as 20|50);setHistoryFilters(f=>({school:{...f.school,page:0},class:{...f.class,page:0}}));setPresenceHistory(null);}}>
                  <option value={20}>20 records</option>
                  <option value={50}>50 records</option>
                </select>
              </label>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <a href="#attendance-corrections" onClick={() => { setCorrectionCategory("class"); document.querySelector<HTMLDetailsElement>("#attendance-corrections")?.setAttribute("open",""); }} className="block rounded-xl bg-slate-50 p-3 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-600"><p className="text-xs text-slate-600">Unclosed class sessions</p><p className="text-2xl font-black">{data.openClassSessions.length}</p></a>
              <a href="#attendance-corrections" onClick={() => { setCorrectionCategory("school"); document.querySelector<HTMLDetailsElement>("#attendance-corrections")?.setAttribute("open",""); }} className="block rounded-xl bg-slate-50 p-3 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-600"><p className="text-xs text-slate-600">Unclosed school attendance (last 14 days)</p><p className="text-2xl font-black">{data.openSchoolAttendance.length}</p></a>
            </div>
          </section>
          {historyCategory==="school"&&<section className={box} aria-label="School attendance records">
            <h3 className="text-lg font-black text-slate-900">School check-in and check-out</h3>
            <p className="mt-1 text-sm text-slate-600">Staff arrival and departure across the selected dates. A school check-in does not prove a class was taught.</p>
            <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={exceptionsOnly} onChange={e=>setExceptionsOnly(e.target.checked)}/>Show records with location issues on this page ({(activeHistory?.schoolRecords??[]).filter(d=>needsLocationReview(d.checkInLocation)||needsLocationReview(d.checkOutLocation)).length})</label>
            {schoolRows.length===0?<p className="mt-3 text-sm text-slate-500">{currentHistoryFilter.query?"No school attendance matches this search.":"No saved school attendance within the selected dates and your leadership scope."}</p>:
              <><div className="mt-3 space-y-3 md:hidden">{schoolRows.map(d=><article key={d.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <h4 className="font-black text-slate-950">{d.name||"Staff member"}</h4><p className="mt-1 text-xs text-slate-600">{data.campuses.find(c=>c.id===d.campusId)?.name??"School campus"} · {d.date}</p>
                <p className="mt-2"><strong>Check-in:</strong> {dateTime(d.in)}</p><p><strong>Check-out:</strong> {dateTime(d.out)}{d.administrativelyClosed?" (administratively closed)":""}</p>
                <AttendanceLocationEvidence location={d.checkInLocation} label="Arrival location"/>{d.out&&<AttendanceLocationEvidence location={d.checkOutLocation} label="Departure location"/>}
              </article>)}</div><div className="mt-3 hidden overflow-x-auto md:block"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b text-slate-600"><th className="p-2">Staff</th><th className="p-2">Campus</th><th className="p-2">School date</th><th className="p-2">School check-in recorded</th><th className="p-2">School check-out recorded</th></tr></thead>
                <tbody>{schoolRows.map((d,i)=><tr key={i} className="border-b"><td className="p-2">{d.name}</td><td className="p-2">{data.campuses.find(c=>c.id===d.campusId)?.name??"School campus"}</td><td className="p-2">{d.date}</td><td className="p-2">{dateTime(d.in)}<AttendanceLocationEvidence location={d.checkInLocation} label="Arrival location"/></td><td className="p-2">{dateTime(d.out)}{d.out&&<AttendanceLocationEvidence location={d.checkOutLocation} label="Departure location"/>}{d.administrativelyClosed?" (administratively closed)":""}</td></tr>)}</tbody></table></div></>}
          </section>}
          {historyCategory==="class"&&<section className={box} aria-label="Class attendance records">
            <h3 className="text-lg font-black text-slate-900">Class lesson check-in and check-out</h3>
            <p className="mt-1 text-sm text-slate-600">Recorded attendance for individual subject lessons across the selected dates. Only actual class check-ins appear; unchecked lessons are not counted as delivered.</p>
            {classRows.length===0?<p className="mt-3 text-sm text-slate-500">{currentHistoryFilter.query?"No class check-ins match this search.":"No class lesson check-ins have been recorded in the selected dates within your scope."}</p>:
              <><div className="mt-3 space-y-3 md:hidden">{classRows.map(p=><article key={p.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <h4 className="font-black text-slate-950">{p.teacher||"Assigned teacher"}</h4><p className="mt-1 text-xs text-slate-600">{p.class} · {p.subject} · {p.date}</p>
                <p className="mt-2"><strong>Class check-in:</strong> {dateTime(p.in)}</p><p><strong>Class check-out:</strong> {dateTime(p.out)}{p.administrativelyClosed?" (admin)":""}</p><p><strong>Outcome:</strong> {p.outcome||"In progress"}</p>
              </article>)}</div><div className="mt-3 hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-slate-600"><th className="p-2">Teacher</th><th className="p-2">Class / subject</th><th className="p-2">School date</th><th className="p-2">Class check-in recorded</th><th className="p-2">Class check-out recorded</th><th className="p-2">Lesson outcome</th></tr></thead>
                <tbody>{classRows.map(p=><tr key={p.id} className="border-b"><td className="p-2">{p.teacher}</td><td className="p-2">{p.class} · {p.subject}</td><td className="p-2">{p.date}</td><td className="p-2">{dateTime(p.in)}</td><td className="p-2">{dateTime(p.out)}{p.administrativelyClosed?" (admin)":""}</td><td className="p-2">{p.outcome||"In progress"}</td></tr>)}</tbody></table></div></>}
          </section>}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <span className="text-slate-600">
              {historyCategory==="school"?"School records":"Class records"}: {activeHistory?.total??"—"} · Page {currentHistoryFilter.page+1}
              {activeHistory&&activeHistory.total>0?" of "+Math.ceil(activeHistory.total/historyPageSize):""}
            </span>
            <div className="flex gap-2">
              <button type="button" disabled={historyBusy||currentHistoryFilter.page===0}
                onClick={()=>{setHistoryFilters(f=>({...f,[historyCategory]:{...f[historyCategory],page:Math.max(0,f[historyCategory].page-1)}}));setPresenceHistory(null);}}
                className="rounded-lg border px-3 py-2 font-bold disabled:opacity-40">Previous</button>
              <button type="button" disabled={historyBusy||!activeHistory||activeHistory.total<=(currentHistoryFilter.page+1)*historyPageSize}
                onClick={()=>{setHistoryFilters(f=>({...f,[historyCategory]:{...f[historyCategory],page:f[historyCategory].page+1}}));setPresenceHistory(null);}}
                className="rounded-lg border px-3 py-2 font-bold disabled:opacity-40">Next</button>
            </div>
          </div>
          <details id="attendance-corrections" open={correctionCategory === "missed" ? true : undefined} tabIndex={-1} className={box + " scroll-mt-24"}>
            <summary className="cursor-pointer text-lg font-black text-slate-900">Administrative corrections ({data.openClassSessions.length+data.openSchoolAttendance.length} open)</summary>
          {correctionCategory === "missed" && missedCheckouts.length === 0 && <p className="mt-3 text-sm text-slate-600">No missed class checkouts need review.</p>}
          {(correctionCategory === "missed" ? missedCheckouts.length > 0 : data.openClassSessions.length>0||data.openSchoolAttendance.length>0)&&<div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="font-black text-amber-900">Correct an attendance record with supporting information</h3>
            <p className="my-2 text-sm text-amber-900">An authorised leader can close an unfinished session. A corrected lesson is marked unverified, not as proof that teaching occurred. Staff should explain missed check-outs through Issues &amp; Escalations.</p>
            <label className="block text-xs font-bold">Correction reason and supporting reference (at least 15 characters)</label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-inherit"><span>Reason, verified information and issue reference.</span><textarea className={field} rows={2} maxLength={1000} value={reconcileReason} onChange={e=>setReconcileReason(e.target.value)} placeholder="Reason, verified information and issue reference."/></label>
            {correctionCategory && <p className="text-sm">{correctionCategory === "missed" ? "Showing missed class checkouts from previous school dates." : `Showing ${correctionCategory} records`} · <button type="button" className="underline" onClick={() => setCorrectionCategory(null)}>Show all</button></p>}
            {correctionCategory !== "school" && (correctionCategory === "missed" ? missedCheckouts : data.openClassSessions).map(x=><div key={x.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm">
              <span><b>{x.teacher}</b> · {x.class} · {x.subject} · School date: {x.date} · Class check-in: {dateTime(x.in)}</span>
              <button disabled={Boolean(busy)||reconcileReason.trim().length<15} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-40" onClick={()=>void act("class_reconcile",{classSessionId:x.id,reason:reconcileReason},"Class administratively closed as unverified.")}>Close as unverified</button>
            </div>)}
            {correctionCategory !== "class" && correctionCategory !== "missed" && data.openSchoolAttendance.map(x=><div key={x.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm">
              <span><b>{x.teacher}</b> · School date: {x.date} · School check-in: {dateTime(x.in)}</span>
              <button disabled={Boolean(busy)||reconcileReason.trim().length<15} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-40" onClick={()=>void act("school_reconcile",{presenceId:x.id,reason:reconcileReason},"School attendance administratively closed.")}>Record admin closure</button>
            </div>)}
          </div>}

          </details>
        </div>}
        {tab==="day"&&<CampusLocationPanel school={organisationId}/>}
        </>}
      </>}
    </div>
  </div>;
}
