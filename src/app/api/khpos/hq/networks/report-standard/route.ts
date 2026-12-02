import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
async function handle(request:Request,write:boolean){
 try{
  const token=bearerTokenFromRequest(request);if(!token)throw new KhposAuthError("Sign in to continue.",401);
  const user=await verifyKhposAccessToken(token),org=new URL(request.url).searchParams.get("organisationId");
  if(org!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(org))return reply({ok:false,error:"Invalid school."},400);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw new KhposAuthError("Report standard unavailable.",503);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  if(write){
   const raw=await request.text();if(raw.length>8000)return reply({ok:false,error:"Request too large."},413);
   const body:unknown=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))return reply({ok:false,error:"Invalid action."},400);
   const {error}=await db.rpc("kaec_hq_report_standard_action",{p_actor:user.id,p_email:user.email,p_org:org,p_input:body,p_aal:user.aal});
   if(error){if(error.code==="42501")return reply({ok:false,error:error.message},403);if(error.code==="P0001"||error.code==="23505")return reply({ok:false,error:error.code==="23505"?"Already adopted.":error.message},409);console.error("[report-standard]",error.code);return reply({ok:false,error:"Standard action failed. Check the details."},400);}
  }
  const {data,error}=await db.rpc("kaec_hq_report_standard_snapshot",{p_actor:user.id,p_email:user.email,p_org:org});
  if(error){if(error.code==="42501")return reply({ok:false,error:"KNS network leadership required."},403);console.error("[report-standard]",error.code);return reply({ok:false,error:"Report standard could not load."},503);}
  return reply({ok:true,snapshot:data});
 }catch(e){if(e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);if(e instanceof SyntaxError)return reply({ok:false,error:"Invalid JSON."},400);console.error("[report-standard]",e);return reply({ok:false,error:"Report standard unavailable."},503);}
}
export async function GET(request:Request){return handle(request,false);}
export async function POST(request:Request){return handle(request,true);}
