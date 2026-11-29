import {timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {rosterServiceClient} from "@/lib/khpos/roster-schedule";
const schema=z.object({workspace:z.uuid(),parentId:z.uuid(),remoteParents:z.array(z.object({school:z.uuid(),parent:z.uuid()})).max(30),learners:z.array(z.object({id:z.uuid(),school:z.uuid().nullable(),learner:z.uuid().nullable()})).max(30)});
export async function POST(request:Request){
 const headers={"Cache-Control":"private, no-store"};
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim(),expected=Buffer.from("Bearer "+key),supplied=Buffer.from(request.headers.get("authorization")??"");
 if(!key||key.length<32||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return Response.json(null,{status:403,headers});
 const raw=await request.text();if(raw.length>16000)return Response.json(null,{status:413,headers});
 const parsed=schema.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));if(!parsed.success)return Response.json(null,{status:400,headers});
 const p=parsed.data,{data,error}=await rosterServiceClient().rpc("khpos_parent_messages_server",{p_workspace:p.workspace,p_parent:p.parentId,p_remote:p.remoteParents,p_learners:p.learners});
 return Response.json(error?null:{messages:data},{status:error?503:200,headers});
}
