import { z } from "zod";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
export const runtime = "nodejs";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const pairing={campus:z.uuid(),source:z.uuid(),target:z.uuid()};
const command=z.discriminatedUnion("action",[
 z.object({action:z.literal("preview"),...pairing}).strict(),
 z.object({action:z.literal("copy"),...pairing,request:z.uuid(),token:z.string().regex(/^[0-9a-f]{32}$/),
  ids:z.array(z.uuid()).min(1).max(25),schemeSource:z.enum(["KSI","SIS","external","manual"]),
  schemeReference:z.string().trim().min(3).max(1000),timetableReference:z.string().trim().min(3).max(1000),
  expectedWeeks:z.number().int().min(1).max(24),confirmed:z.literal(true)}).strict()
]);
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const token=bearerTokenFromRequest(request),school=z.uuid().safeParse((await params).id);
 if(!token||!school.success) return reply({error:"Sign in to prepare teaching assignments."},401);
 let actor:string;
 try{actor=(await verifyKhposAccessToken(token)).id;}catch{return reply({error:"Sign in to prepare teaching assignments."},401);}
 const input=await request.text().then(raw=>raw.length<=8000?command.safeParse(JSON.parse(raw)):null).catch(()=>null);
 if(!input?.success) return reply({error:"Review an exact assignment batch and provide the new term's real scheme and timetable references."},400);
 const cmd=input.data,scope={p_actor:actor,p_school:school.data,p_campus:cmd.campus,p_source:cmd.source,p_target:cmd.target};
 try{
  const db=rosterServiceClient();
  const {data,error}=cmd.action==="preview"?await db.rpc("khpos_teaching_assignment_rollover_preview",scope):
    await db.rpc("khpos_teaching_assignment_rollover_apply",{...scope,p_request:cmd.request,p_token:cmd.token,p_ids:cmd.ids,
      p_scheme_source:cmd.schemeSource,p_scheme_reference:cmd.schemeReference,p_timetable_reference:cmd.timetableReference,p_expected_weeks:cmd.expectedWeeks});
  if(error?.code==="42501") return reply({error:"You are not currently authorised to prepare this campus's teaching assignments."},403);
  if(error?.code==="22023") return reply({error:error.message||"Refresh the assignment preview."},409);
  if(error?.code==="23505") return reply({error:"A destination assignment may already exist. Refresh the preview before retrying."},409);
  if(error) return reply({error:"Assignment reuse could not finish. Retry the same reviewed batch."},503);
  return reply({result:data});
 }catch{return reply({error:"Assignment reuse could not finish. Retry the same reviewed batch."},503);}
}
