import { UUID_RE } from "@/lib/http";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import { z } from "zod";
const headers={"Cache-Control":"private, no-store"};
const archive=z.object({policyId:z.uuid(),reason:z.string().trim().min(10).max(1000)});
async function run(request:Request,id:string,write:boolean){
 if(!UUID_RE.test(id))return Response.json(null,{status:404,headers});
 const token=bearerTokenFromRequest(request);
 if(!token)return Response.json(null,{status:401,headers});
 try{
  const user=await verifyKhposAccessToken(token);
  const query=new URL(request.url).searchParams;
  let action=query.get("action")??"archives",policy=query.get("policy"),reason:string|null=null;
  if(write){
   const raw=await request.text();if(raw.length>8192)return Response.json(null,{status:413,headers});
   const parsed=archive.safeParse(await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null));
   if(!parsed.success)return Response.json({error:"Provide a reason for archiving this policy."},{status:400,headers});
   action="archive";policy=parsed.data.policyId;reason=parsed.data.reason;
  }else if(!["archives","staff"].includes(action)||(action==="staff"&&(!policy||!UUID_RE.test(policy)))){
   return Response.json(null,{status:400,headers});
  }
  const {data,error}=await rosterServiceClient().rpc("khpos_policy_maintenance_server",{p_actor:user.id,p_school:id,p_action:action,p_policy:policy,p_reason:reason});
  if(error)return Response.json({error:error.code==="22023"||error.code==="42501"?error.message:"Policy information is unavailable."},{status:error.code==="42501"?403:error.code==="22023"?400:503,headers});
  return Response.json({result:data},{headers});
 }catch{return Response.json({error:"Policy maintenance is unavailable."},{status:503,headers});}
}
export async function GET(request:Request,context:{params:Promise<{id:string}>}){return run(request,(await context.params).id,false);}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){return run(request,(await context.params).id,true);}
