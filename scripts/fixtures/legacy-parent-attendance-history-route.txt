import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const input=z.object({
 workspace:z.uuid(),
 learners:z.array(z.object({id:z.uuid(),school:z.uuid().nullable(),learner:z.uuid().nullable()})).max(30),
 period:z.enum(["day","week","month","term"]),
 day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
 const expected=Buffer.from("Bearer "+key),supplied=Buffer.from(request.headers.get("authorization")??"");
 if(!key||key.length<32||expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return json({error:"Unavailable."},403);
 try{
  const raw=await request.text();
  if(raw.length>8192)return json({error:"Request too large."},413);
  const parsed=input.safeParse(JSON.parse(raw));
  if(!parsed.success)return json({error:"Invalid attendance request."},400);
  const {workspace,learners,period,day}=parsed.data;
  const {data,error}=await rosterServiceClient().rpc("khpos_parent_attendance_history_server",{p_workspace:workspace,p_learners:learners,p_period:period,p_day:day});
  if(error)return json({error:"Attendance history unavailable."},error.code==="22023"?400:503);
  return json(data);
 }catch{return json({error:"Attendance history unavailable."},400);}
}
