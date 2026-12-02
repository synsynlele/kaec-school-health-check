import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
async function context(request:Request){
 const token=bearerTokenFromRequest(request);if(!token)throw new KhposAuthError("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);
 const project=new URL(request.url).searchParams.get("projectId");
 if(project!==null&&!uuid.test(project))throw new KhposAuthError("Invalid launch project.",400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new KhposAuthError("Campus Launch Centre unavailable.",503);
 return {user,project,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
type Context=Awaited<ReturnType<typeof context>>;
async function snapshot(c:Context,project=c.project){
 const {data,error}=await c.db.rpc("kaec_hq_launch_snapshot",{p_actor:c.user.id,p_email:c.user.email,p_project:project});
 if(error){if(error.code==="42501")return reply({ok:false,error:"Launch project outside your appointment."},403);console.error("[launch-snapshot]",error.code);return reply({ok:false,error:"Campus Launch Centre could not load."},503);}
 return reply({ok:true,snapshot:data});
}
function failure(e:unknown){if(e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);if(e instanceof SyntaxError)return reply({ok:false,error:"Invalid JSON."},400);console.error("[launch-centre]",e);return reply({ok:false,error:"Campus Launch Centre unavailable."},503);}
export async function GET(request:Request){try{return await snapshot(await context(request));}catch(e){return failure(e);}}
export async function POST(request:Request){
 try{
  const c=await context(request),raw=await request.text();if(raw.length>10000)return reply({ok:false,error:"Request too large."},413);
  const body:unknown=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))return reply({ok:false,error:"Invalid launch action."},400);
  const {data,error}=await c.db.rpc("kaec_hq_launch_action",{p_actor:c.user.id,p_email:c.user.email,p_input:body,p_aal:c.user.aal});
  if(error){if(error.code==="42501")return reply({ok:false,error:error.message},403);if(error.code==="P0001")return reply({ok:false,error:error.message},409);if(error.code==="23505")return reply({ok:false,error:"This project or campus is already registered."},409);console.error("[launch-action]",error.code);return reply({ok:false,error:"Check the launch details and try again."},400);}
  return await snapshot(c,data as string);
 }catch(e){return failure(e);}
}
