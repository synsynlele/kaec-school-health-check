import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
export async function GET(request:Request){
 try{
  const token=bearerTokenFromRequest(request);if(!token)throw new KhposAuthError("Sign in to continue.",401);
  const user=await verifyKhposAccessToken(token),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw new KhposAuthError("Network intelligence unavailable.",503);
  const {data,error}=await createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).rpc("kaec_hq_network_intelligence",{p_actor:user.id,p_email:user.email});
  if(error){if(error.code==="42501")return reply({ok:false,error:"Network intelligence outside your appointment."},403);console.error("[network-intelligence]",error.code);return reply({ok:false,error:"Network intelligence could not load."},503);}
  return reply({ok:true,snapshot:data});
 }catch(e){if(e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);console.error("[network-intelligence]",e);return reply({ok:false,error:"Network intelligence unavailable."},503);}
}
