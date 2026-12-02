import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { bearerTokenFromRequest, verifyKhposAccessToken, KhposAuthError } from "@/lib/khpos/auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
async function context(request:Request){
 const token=bearerTokenFromRequest(request);
 if(!token)throw new KhposAuthError("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);
 const engagement=new URL(request.url).searchParams.get("engagementId");
 if(engagement!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(engagement))throw new KhposAuthError("Invalid school selection.",400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new KhposAuthError("Partner oversight unavailable.",503);
 return {user,engagement,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
type Context=Awaited<ReturnType<typeof context>>;
async function snapshot(c:Context){
 const {data,error}=await c.db.rpc("kaec_hq_partner_lead_snapshot",{p_actor:c.user.id,p_email:c.user.email,p_engagement:c.engagement});
 if(error){if(error.code==="42501")return reply({ok:false,error:"Partner leadership appointment required."},403);
 console.error("[partner-lead]",error.code);return reply({ok:false,error:"Partner oversight could not load."},503);}
 return reply({ok:true,snapshot:data});
}
function failure(error:unknown){
 if(error instanceof KhposAuthError)return reply({ok:false,error:error.message},error.status);
 if(error instanceof SyntaxError)return reply({ok:false,error:"Invalid JSON."},400);
 console.error("[partner-lead]",error);return reply({ok:false,error:"Partner oversight unavailable."},503);
}
export async function GET(request:Request){try{return await snapshot(await context(request));}catch(error){return failure(error);}}
export async function POST(request:Request){
 try{
  const c=await context(request);if(!c.engagement)return reply({ok:false,error:"Select a partner school."},400);
  const raw=await request.text();if(raw.length>8000)return reply({ok:false,error:"Request is too large."},413);
  const payload:unknown=JSON.parse(raw);if(!payload||typeof payload!=="object"||Array.isArray(payload))return reply({ok:false,error:"Invalid review."},400);
  const {error}=await c.db.rpc("kaec_hq_partner_lead_review",{p_actor:c.user.id,p_email:c.user.email,p_engagement:c.engagement,p_input:payload,p_aal:c.user.aal});
  if(error){if(error.code==="42501")return reply({ok:false,error:error.message},403);
   if(error.code==="P0001")return reply({ok:false,error:error.message},409);
   console.error("[partner-lead-review]",error.code);return reply({ok:false,error:"Review could not be saved."},400);}
  return await snapshot(c);
 }catch(error){return failure(error);}
}
