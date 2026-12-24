import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import {attendanceDay,attendanceProof,attendanceProofArgs,attendanceReply,attendanceRequestGate} from "@/lib/khpos/ops/parent-attendance-bridge";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const input=z.object({...attendanceProof,period:z.enum(["day","week","month","term"]),day:attendanceDay.nullable()}).strict();
const history=z.object({today:attendanceDay,anchor:attendanceDay,learners:z.array(z.object({
 id:z.uuid(),from:attendanceDay,to:attendanceDay,term:z.object({name:z.string(),session:z.string()}).nullable(),
 fallback:z.boolean(),days:z.array(z.object({day:attendanceDay,status:z.enum(["present","late","absent","excused","pending","unrecorded"])})).max(366),
})).max(30)});

export async function POST(request:Request){
 const blocked=attendanceRequestGate(request);if(blocked)return blocked;
 try{
  const raw=await request.text();
  if(raw.length>8192)return attendanceReply({error:"Request too large."},413);
  const parsed=input.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));
  if(!parsed.success)return attendanceReply({error:"Invalid attendance request."},400);
  const {data,error}=await rosterServiceClient().rpc("khpos_parent_attendance_history_guarded",{
   ...attendanceProofArgs(parsed.data),p_period:parsed.data.period,p_day:parsed.data.day,
  });
  if(error)return attendanceReply({error:"Attendance history unavailable."},error.code==="22023"?400:error.code==="42501"?403:503);
  const result=history.safeParse(data);
  const ids=new Set(parsed.data.learners.map(l=>l.id));
  if(!result.success||ids.size!==parsed.data.learners.length||result.data.learners.length!==ids.size
    ||result.data.learners.some(l=>!ids.delete(l.id)||l.days.some(d=>d.day<l.from||d.day>l.to))||ids.size)
    return attendanceReply({error:"Attendance history unavailable."},503);
  return attendanceReply(result.data,200,true);
 }catch{return attendanceReply({error:"Attendance history unavailable."},503);}
}
