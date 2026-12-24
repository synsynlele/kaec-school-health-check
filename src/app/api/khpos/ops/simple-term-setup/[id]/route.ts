import {z} from "zod";
import {bearerTokenFromRequest,verifyKhposAccessToken} from "@/lib/khpos/auth";
import {rosterServiceClient} from "@/lib/khpos/roster-schedule";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const scope={campus:z.uuid(),source:z.uuid(),target:z.uuid()};
const command=z.discriminatedUnion("action",[
 z.object({action:z.literal("preview"),...scope}).strict(),
 z.object({action:z.literal("prepare"),...scope,request:z.uuid(),token:z.string().regex(/^[0-9a-f]{32}$/),confirmed:z.literal(true)}).strict(),
 z.object({action:z.literal("coverage_preview"),...scope}).strict(),
 z.object({action:z.literal("coverage_prepare"),...scope,request:z.uuid(),token:z.string().regex(/^[0-9a-f]{32}$/),confirmed:z.literal(true)}).strict()
]);
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const token=bearerTokenFromRequest(req),school=z.uuid().safeParse((await params).id);
 if(!token||!school.success)return reply({error:"Sign in to prepare the next term."},401);
 let actor:string;try{actor=(await verifyKhposAccessToken(token)).id;}catch{return reply({error:"Sign in to prepare the next term."},401);}
 const input=await req.text().then(raw=>raw.length<=2000?command.safeParse(JSON.parse(raw)):null).catch(()=>null);
 if(!input?.success)return reply({error:"Review the exact next-term setup first."},400);
 const cmd=input.data,args={p_actor:actor,p_school:school.data,p_campus:cmd.campus,p_source:cmd.source,p_target:cmd.target};
 try{
  const db=rosterServiceClient();
  const {data,error}=cmd.action==="preview"?await db.rpc("khpos_simple_term_setup_preview",args):
   cmd.action==="coverage_preview"?await db.rpc("khpos_complete_term_timetable_preview",args):
   await db.rpc(cmd.action==="coverage_prepare"?"khpos_complete_term_timetable_apply":"khpos_simple_term_setup_apply",{...args,p_request:cmd.request,p_token:cmd.token});
  if(error?.code==="42501")return reply({error:"Your current appointment does not permit preparation for this campus."},403);
  if(error?.code==="22023")return reply({error:error.message||"Refresh the next-term preview."},409);
  if(error?.code==="23505")return reply({error:"A record changed while preparing the term. Refresh the preview."},409);
  if(error)return reply({error:"Preparation could not finish. Retry the same reviewed request."},503);
  return reply({result:data});
 }catch{return reply({error:"Preparation could not finish. Retry the same reviewed request."},503);}
}
