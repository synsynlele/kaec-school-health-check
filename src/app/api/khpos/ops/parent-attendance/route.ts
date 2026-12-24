import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import {attendanceDay,attendanceProof,attendanceProofArgs,attendanceReply,attendanceRequestGate} from "@/lib/khpos/ops/parent-attendance-bridge";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const input=z.object(attendanceProof).strict();
const notices=z.array(z.object({id:z.uuid(),day:attendanceDay,status:z.literal("absent")})).max(210);

export async function POST(request:Request){
 const blocked=attendanceRequestGate(request);if(blocked)return blocked;
 try{
  const raw=await request.text();
  if(raw.length>8192)return attendanceReply({error:"Request too large."},413);
  const parsed=input.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));
  if(!parsed.success)return attendanceReply({error:"Invalid attendance request."},400);
  const {data,error}=await rosterServiceClient().rpc("khpos_parent_attendance_guarded",attendanceProofArgs(parsed.data));
  if(error)return attendanceReply({error:"Attendance notices unavailable."},error.code==="42501"?403:503);
  const result=notices.safeParse(data);
  const ids=new Set(parsed.data.learners.map(l=>l.id));
  if(!result.success||ids.size!==parsed.data.learners.length||result.data.some(n=>!ids.has(n.id))
   ||new Set(result.data.map(n=>n.id+":"+n.day)).size!==result.data.length)return attendanceReply({error:"Attendance notices unavailable."},503);
  return attendanceReply({notices:result.data},200,true);
 }catch{return attendanceReply({error:"Attendance notices unavailable."},503);}
}
