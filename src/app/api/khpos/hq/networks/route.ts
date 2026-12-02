import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { bearerTokenFromRequest, verifyKhposAccessToken, KhposAuthError } from "@/lib/khpos/auth";

export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(value:unknown,status=200) {
  return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
}
function failure(error:unknown) {
  if(error instanceof KhposAuthError)return reply({ok:false,error:error.message},error.status);
  console.error("[kaec-hq-networks]",error);
  return reply({ok:false,error:"Network supervision is temporarily unavailable."},503);
}
async function authenticate(request:Request) {
  const token=bearerTokenFromRequest(request);
  if(!token)throw new KhposAuthError("Sign in to continue.",401);
  return verifyKhposAccessToken(token);
}
function db(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw new Error("Network database unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function snapshot(user:Awaited<ReturnType<typeof authenticate>>) {
  const {data,error}=await db().rpc("kaec_hq_network_snapshot",{p_actor:user.id,p_email:user.email});
  if(error) {
    if(error.code==="42501")return reply({ok:false,error:"No active network appointment."},403);
    console.error("[kaec-hq-network-snapshot]",error.code);
    return reply({ok:false,error:"Network register could not load. Check with Headquarters."},503);
  }
  return reply({ok:true,snapshot:data});
}
export async function GET(request:Request){
  try{return await snapshot(await authenticate(request));}catch(error){return failure(error);}
}
export async function POST(request:Request){
  try{
    const user=await authenticate(request);
    if(user.aal!=="aal2")return reply({ok:false,error:"Verify MFA to change network appointments."},403);
    const raw=await request.text();
    if(raw.length>8000)return reply({ok:false,error:"Network request is too large."},413);
    const body:unknown=JSON.parse(raw);
    if(!body||typeof body!=="object"||Array.isArray(body))return reply({ok:false,error:"Invalid action."},400);
    const {error}=await db().rpc("kaec_hq_network_action",{p_actor:user.id,p_email:user.email,p_input:body});
    if(error){
      if(error.code==="42501")return reply({ok:false,error:"This action is outside your network authority."},403);
      if(error.code==="P0001")return reply({ok:false,error:error.message},409);
      console.error("[kaec-hq-network-action]",error.code);
      return reply({ok:false,error:"Network action could not be completed. Refresh and check the details."},400);
    }
    return await snapshot(user);
  }catch(error){if(error instanceof SyntaxError)return reply({ok:false,error:"Invalid JSON."},400);return failure(error);}
}
