import type { AttendanceLocation } from "@/lib/khpos/attendance-location";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
let client: SupabaseClient | null = null;

export interface KhposPresencePeriod {
  id: string; streamId: string; weekday: number; start: string; end: string; room: string | null;
  campusId: string; class: string; subject: string; teacher: string;
  teacherUserId: string; termActive: boolean;
  termStartDate?: string; termEndDate?: string;
  teachingGroupKind?: "whole_class" | "department" | "elective" | "custom" | null;
  teachingGroupLabel?: string | null;
  parallelBlockLabel?: string | null;
  parallelVerified?: boolean;
  parallelVerifiedBy?: string | null;
  session: null | { id: string; in: string; out: string | null; outcome: string | null; topic: string | null; administrativelyClosed: boolean };
}
export interface KhposHqlsDomain {
  code: string; score: number; evidence: string; automaticFailure: boolean;
}
export interface KhposHqlsObservation {
  id: string; streamId: string; teacherUserId: string; mode: "full" | "walk";
  rubricVersion?: "KAEC-HQLS-CLASSROOM-v1" | "KAEC-HQLS-CLASSROOM-v2"; // Unversioned history predates the six-stage rubric.
  domains: KhposHqlsDomain[]; total: number | null; band: "model" | "developing" | "violation" | null;
  automaticFailure: boolean; strengths: string; improvement: string | null;
  coaching: string | null; due: string | null; coachingWorkId: string | null;
  teacherResponse: string | null; acknowledgedAt: string | null; observedAt: string;
}
export type SchoolClosure = { campus_id: string | null; kind: "closure" | "no_lessons"; title?: string | null; start_day: string; end_day: string };

export type AttendanceCalendarTerm = { campus_id: string | null; status: string; start_date: string; end_date: string };

export interface KhposPresenceWorkspace {
  calendarClosures?: SchoolClosure[];
  calendarTerms?: AttendanceCalendarTerm[];
  sectionalScheduleStreamIds?: string[];
  lessonScheduleStreamIds?: string[];
  assessmentScheduleStreamIds?: string[];
  observationStreamIds?: string[];
  localDay: string; userId: string; canManage: boolean; canEnablePilot: boolean; pilotEnabled: boolean; canEnableHqls: boolean; hqlsEnabled: boolean; staff: null | { id: string; name: string; campusId: string | null };
  campuses: Array<{ id: string; name: string }>;
  todayPresence: null | { checkInLocation?: AttendanceLocation | null; checkOutLocation?: AttendanceLocation | null; id: string; campusId: string; in: string; out: string | null; administrativelyClosed: boolean };
  periods: KhposPresencePeriod[]; observations: KhposHqlsObservation[];
  teamPresence: Array<{ checkInLocation?: AttendanceLocation | null; checkOutLocation?: AttendanceLocation | null; name: string; campusId: string; in: string; out: string | null; administrativelyClosed: boolean }>;
  openClassSessions: Array<{ id: string; date: string; class: string; subject: string; teacher: string; in: string }>;
  previousOpenSchoolAttendance?: Array<{id:string;date:string;in:string}>;
  openSchoolAttendance: Array<{ id: string; date: string; teacher: string; campusId: string; in: string }>;
}
export interface KhposPresenceHistory {
  from: string; to: string; page: number; pageSize: number;
  schoolTotal: number; classTotal: number;
  schoolRecords: Array<{ checkInLocation?:AttendanceLocation|null; checkOutLocation?:AttendanceLocation|null; id:string; name:string; campusId:string; date:string; in:string; out:string|null; administrativelyClosed:boolean }>;
  classRecords: Array<{ id:string; date:string; teacher:string; class:string; subject:string; in:string; out:string|null; topic:string|null; outcome:string|null; administrativelyClosed:boolean }>;
}

export interface KhposFilteredPresenceHistory extends KhposPresenceHistory {
  category: "school" | "class"; search: string; sort: "newest" | "oldest" | "name"; total: number;
}

export async function getFilteredPresenceHistory(
  org:string, actor:string, from:string, to:string,
  category:"school"|"class", search:string, sort:"newest"|"oldest"|"name", page:number, pageSize:20|50
):Promise<KhposFilteredPresenceHistory> {
  const {data,error}=await service().rpc("khpos_ops_presence_history_filtered_server",{
    p_actor:actor,p_org:org,p_from:from,p_to:to,p_category:category,
    p_query:search,p_sort:sort,p_page:page,p_page_size:pageSize
  });
  if(error) fail(error.message);
  if(!data || typeof data!=="object" || Array.isArray(data)) fail("Attendance history could not be loaded.");
  return data as KhposFilteredPresenceHistory;
}

export async function getPresenceHistory(org:string, actor:string, from:string, to:string, page:number):Promise<KhposPresenceHistory> {
  const {data,error}=await service().rpc("khpos_ops_presence_history_server",{
    p_actor:actor,p_org:org,p_from:from,p_to:to,p_page:page,p_page_size:50
  });
  if(error) fail(error.message);
  if(!data || typeof data!=="object" || Array.isArray(data)) fail("Attendance history could not be loaded.");
  return data as KhposPresenceHistory;
}

export class KhposPresenceError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}
function service() {
  if (!url || !key) throw new KhposPresenceError("Teaching attendance is not configured.", 503);
  return client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function fail(message: string) {
  const status = /does not exist|could not find the function|not configured|schema cache/i.test(message)
    ? 503 : /only|membership|authorised|permitted|active staff|another school|independent observer/i.test(message)
      ? 403 : 400;
  throw new KhposPresenceError(message, status);
}
export async function getPresenceWorkspace(org: string, actor: string): Promise<KhposPresenceWorkspace> {
  const { data, error } = await service().rpc("khpos_ops_presence_workspace_server", { p_actor: actor, p_org: org });
  if (error) fail(error.message);
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("Attendance could not be loaded.");
  const workspace = data as KhposPresenceWorkspace;
  const date = new Date(workspace.localDay + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  const from = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 6);
  const to = date.toISOString().slice(0, 10);
  // Only return term information for campuses already authorised by the presence RPC.
  // Fetch the current active window even if no periods have been assigned.
  const campusIds = [...new Set([...workspace.campuses.map(campus => campus.id), ...workspace.periods.map(period => period.campusId)])];
  const campusScope = campusIds.length ? "campus_id.is.null,campus_id.in.(" + campusIds.join(",") + ")" : "campus_id.is.null";
  const [closureResult, termResult, previousResult] = await Promise.all([
    service().from("khpos_school_plan_entries")
      .select("campus_id,kind,title,start_day,end_day").eq("organisation_id", org).eq("published", true)
      .is("archived_at", null).is("deleted_at", null)
      .in("kind", ["closure", "no_lessons"]).lte("start_day", to).gte("end_day", from)
      .or(campusScope),
    service().from("khpos_ops_academic_terms")
      .select("campus_id,status,start_date,end_date").eq("organisation_id", org)
      .eq("status", "active").lte("start_date", workspace.localDay).gte("end_date", workspace.localDay)
      .or(campusScope),
    service().rpc("khpos_previous_school_attendance_server",{p_actor:actor,p_org:org,p_input:{}}),
  ]);
  if (closureResult.error) fail(closureResult.error.message);
  if (termResult.error) fail(termResult.error.message);
  if (previousResult.error) fail(previousResult.error.message);
  return { ...workspace, previousOpenSchoolAttendance:previousResult.data,
    calendarClosures: closureResult.data as SchoolClosure[],
    calendarTerms: termResult.data as AttendanceCalendarTerm[] };
}
export async function actOnPresence(org: string, actor: string, mode: string, input: Record<string, unknown>) {
  if(mode==="school_previous_out"){
    const {error}=await service().rpc("khpos_previous_school_attendance_server",{p_actor:actor,p_org:org,p_input:input});
    if(error)fail(error.message);
    return;
  }
  const { error } = await service().rpc("khpos_ops_presence_action_server", {
    p_actor: actor, p_org: org, p_mode: mode, p_input: input
  });
  if (!error) return;
  if ((mode === "period_add" || mode === "period_edit") && error.code === "23505" &&
      /khpos_(?:active_)?period_unique/.test(error.message)) {
    throw new KhposPresenceError("This subject already has a period starting at that time. Edit the existing period or choose another start time.", 409);
  }

  const duplicateStart = mode === "class_in" && error.code === "23505";
  const missingOpenSession = mode === "class_out" &&
    error.message === "You do not have an open class session for this period.";
  if (!duplicateStart && !missingOpenSession) fail(error.message);

  const workspace = await getPresenceWorkspace(org, actor);
  const session = workspace.periods.find(period =>
    period.id === input.periodId && period.teacherUserId === actor
  )?.session;

  // A retry can follow a saved write whose response never reached the phone.
  // Confirm the requested state from the authorised snapshot without another write.
  if (session?.in && (duplicateStart || (session.out && !session.administrativelyClosed))) {
    const { data: ownSession, error: lookupError } = await service().from("khpos_ops_class_sessions")
      .select("id").eq("id", session.id).eq("organisation_id", org)
      .eq("teacher_user_id", actor).eq("local_day", workspace.localDay).maybeSingle();
    if (lookupError) fail(lookupError.message);
    if (ownSession) return workspace;
  }
  if (duplicateStart) {
    const message = error.message.includes("khpos_one_open_class_per_teacher")
      ? "You already have a class in progress. Finish that class first. If you cannot find it, ask your School Guardian to review unfinished sessions."
      : "Attendance already exists for this lesson. Refresh the timetable. If it still looks wrong, ask your School Guardian to review the record.";
    throw new KhposPresenceError(message, 409);
  }
  if (session?.administrativelyClosed) {
    throw new KhposPresenceError("A school leader already closed this class session. Ask your School Guardian if it needs review.", 409);
  }
  fail(error.message);
}

export type WeeklyClassRecord = { periodId: string; date: string; in: string; out: string | null; outcome: string | null; administrativelyClosed: boolean };

export async function getWeeklyClassRecords(org: string, actor: string) {
  const workspace = await getPresenceWorkspace(org, actor);
  const monday = new Date(workspace.localDay + "T12:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const from = monday.toISOString().slice(0, 10);
  const to = sunday.toISOString().slice(0, 10);
  const visible = new Map(workspace.periods.map(period => [period.id, period.teacherUserId]));
  const ids = [...visible.keys()];
  const records: WeeklyClassRecord[] = [];
  // Keep each request below REST URL and row limits.
  for (let index = 0; index < ids.length; index += 100) {
    const { data, error } = await service().from("khpos_ops_class_sessions")
      .select("period_id,teacher_user_id,local_day,checked_in_at,checked_out_at,outcome,closed_by")
      .eq("organisation_id", org).in("period_id", ids.slice(index, index + 100))
      .gte("local_day", from).lte("local_day", to);
    if (error) fail(error.message);
    for (const row of data ?? []) {
      if (visible.get(row.period_id) !== row.teacher_user_id) continue;
      records.push({ periodId: row.period_id, date: row.local_day, in: row.checked_in_at,
        out: row.checked_out_at, outcome: row.outcome, administrativelyClosed: Boolean(row.closed_by) });
    }
  }
  return { from, to, records };
}

/** A person's own authorised historical lesson logs for a bounded report period.
 * This deliberately does not include any other teacher's class sessions, even
 * when the current user also has a leadership role. */
export async function getOwnClassRecordsForReport(org:string,actor:string,from:string,to:string) {
  const valid=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T00:00:00Z"));
  if(!valid(from)||!valid(to)||from>to||
      Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z")>210*86_400_000) {
    throw new KhposPresenceError("Select a report period of no more than 210 days.",400);
  }
  const workspace=await getPresenceWorkspace(org,actor);
  const ids=workspace.periods.filter(p=>p.teacherUserId===actor).map(p=>p.id);
  const records:WeeklyClassRecord[]=[];
  for(let i=0;i<ids.length;i+=75){
    const {data,error}=await service().from("khpos_ops_class_sessions")
      .select("period_id,teacher_user_id,local_day,checked_in_at,checked_out_at,outcome,closed_by")
      .eq("organisation_id",org).eq("teacher_user_id",actor)
      .in("period_id",ids.slice(i,i+75)).gte("local_day",from).lte("local_day",to)
      .limit(801);
    if(error)fail(error.message);
    if((data??[]).length>800||records.length+(data??[]).length>800){
      return {from,to,records:[] as WeeklyClassRecord[],tooMany:true};
    }
    for(const row of data??[])records.push({
      periodId:row.period_id,date:row.local_day,in:row.checked_in_at,
      out:row.checked_out_at,outcome:row.outcome,
      administrativelyClosed:Boolean(row.closed_by),
    });
  }
  return {from,to,records,tooMany:false};
}

export async function getAssessmentAlerts(org: string, actor: string, day: string, nowMs: number) {
  const { data, error } = await service().rpc("khpos_assessment_timetable_server", {
    p_actor: actor, p_org: org, p_mode: "list", p_input: { from: day },
  });
  if (error) fail(error.message);
  const endOfDay = Date.parse(day + "T00:00:00+01:00") + 86400000;
  const entries = data as { id: string; mine: boolean; title: string; class_label: string;
    starts_at: string; ends_at: string; checked_in_at: string | null }[];
  return entries.filter(entry => entry.mine && !entry.checked_in_at &&
    Date.parse(entry.starts_at) < endOfDay && nowMs <= Date.parse(entry.ends_at) + 1800000)
    .map(entry => ({
      id: "assessment:" + entry.id, title: entry.title + " · " + entry.class_label,
      detail: "Open Tests & exams to check the time and record attendance.",
      href: `/khpos/${org}/teaching-presence?tab=exams`, dueAt: entry.starts_at,
      urgent: false, level: "action" as const, category: "assessment",
    }));
}

// Preview must be bound to an isolated Supabase branch before this feature is usable.
export function verifyTeachingPreviewIsolation() {
  if (process.env.VERCEL_ENV !== "preview") return;
  const ref = process.env.KHPOS_TEACHING_PREVIEW_DB_REF?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) || !url) {
    throw new KhposPresenceError("Teaching preview requires an isolated Supabase branch.", 503);
  }
  let hostname = "";
  try { hostname = new URL(url).hostname.toLowerCase(); }
  catch { throw new KhposPresenceError("Invalid preview Supabase URL.", 503); }
  if (ref === "rlpciatblisxnuuiekkf" || hostname !== ref + ".supabase.co") {
    throw new KhposPresenceError("Teaching preview cannot use the live KHP-OS database.", 503);
  }
}
