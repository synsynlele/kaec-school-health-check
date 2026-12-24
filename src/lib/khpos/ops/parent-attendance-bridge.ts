import {timingSafeEqual} from "node:crypto";
import {z} from "zod";
export const attendanceScope="parent-learner-v1";
const headers={"Cache-Control":"private, no-store"};
export const attendanceReply=(body:unknown,status=200,verified=false)=>Response.json(body,{status,headers:verified?{...headers,"X-KHPOS-Attendance-Scope":attendanceScope}:headers});
export const attendanceProof={
 workspace:z.uuid(),parentId:z.uuid(),
 parents:z.array(z.object({school:z.uuid(),parent:z.uuid()}).strict()).max(30),
 learners:z.array(z.object({id:z.uuid(),school:z.uuid().nullable(),learner:z.uuid().nullable()}).strict().refine(r=>(r.school===null)===(r.learner===null))).min(1).max(30),
};
export const attendanceDay=z.iso.date();
export function attendanceRequestGate(request:Request){
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
 const expected=Buffer.from("Bearer "+key),supplied=Buffer.from(request.headers.get("authorization")??"");
 if(!key||key.length<32||expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return attendanceReply({error:"Unavailable."},403);
 if(request.headers.get("x-khpos-attendance-scope")!==attendanceScope)return attendanceReply({error:"Attendance access unavailable."},400);
 return null;
}
export function attendanceProofArgs(input:{workspace:string;parentId:string;parents:{school:string;parent:string}[];learners:{id:string;school:string|null;learner:string|null}[]}){
 return {p_workspace:input.workspace,p_parent:input.parentId,p_parents:input.parents,p_learners:input.learners};
}
