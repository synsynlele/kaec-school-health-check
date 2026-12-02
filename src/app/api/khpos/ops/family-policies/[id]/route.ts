import { UUID_RE } from "@/lib/http";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import { z } from "zod";
const headers={"Cache-Control":"private, no-store"};
const mode=z.enum(["hidden","read","acknowledge"]);
const schema=z.object({versionId:z.uuid(),parents:mode,learners:mode});
async function run(request:Request,id:string,write:boolean){
  if(!UUID_RE.test(id))return Response.json(null,{status:404,headers});
  const token=bearerTokenFromRequest(request);
  if(!token)return Response.json(null,{status:401,headers});
  try{
    const actor=await verifyKhposAccessToken(token);
    const raw=write?await request.text():"";
    if(raw.length>4096)return Response.json(null,{status:413,headers});
    const parsed=write?schema.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null)):null;
    if(parsed&&!parsed.success)return Response.json({error:"Choose valid publication settings."},{status:400,headers});
    const {data,error}=await rosterServiceClient().rpc("khpos_family_policy_admin",{
      p_actor:actor.id,p_school:id,p_action:write?"set":"list",
      ...(parsed?.success?{p_version:parsed.data.versionId,p_parents:parsed.data.parents,p_learners:parsed.data.learners}:{})
    });
    if(error)return Response.json({error:error.code==="42501"?"You cannot manage this policy publication.":"Policy publication unavailable."},{status:error.code==="42501"?403:503,headers});
    return Response.json(data,{headers});
  }catch{return Response.json({error:"Policy publication unavailable. Sign in again if necessary."},{status:503,headers});}
}
export async function GET(request:Request,context:{params:Promise<{id:string}>}){return run(request,(await context.params).id,false);}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){return run(request,(await context.params).id,true);}
