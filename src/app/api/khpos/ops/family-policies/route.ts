import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
const schema=z.object({workspace:z.uuid(),viewer:z.enum(["parent","learner"]),actor:z.uuid(),learners:z.array(z.object({id:z.uuid(),school:z.uuid().nullable(),learner:z.uuid().nullable()})).max(30),ackVersion:z.uuid().optional()});
export async function POST(request:Request){
 const headers={"Cache-Control":"private, no-store"};
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim(),expected=Buffer.from("Bearer "+key),supplied=Buffer.from(request.headers.get("authorization")??"");
 if(!key||key.length<32||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return Response.json(null,{status:403,headers});
 const raw=await request.text();if(raw.length>16000)return Response.json(null,{status:413,headers});
 const parsed=schema.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));
 if(!parsed.success)return Response.json(null,{status:400,headers});
 const p=parsed.data;
 try{
  const {data,error}=await rosterServiceClient().rpc("khpos_family_policies_server",{p_workspace:p.workspace,p_viewer:p.viewer,p_actor:p.actor,p_learners:p.learners,p_ack_version:p.ackVersion??null});
  return Response.json(error?null:{policies:data},{status:error?(error.code==="42501"?403:503):200,headers});
 }catch{return Response.json(null,{status:503,headers});}
}
