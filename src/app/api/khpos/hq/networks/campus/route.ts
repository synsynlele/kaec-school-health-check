import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { bearerTokenFromRequest, verifyKhposAccessToken, KhposAuthError } from "@/lib/khpos/auth";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
async function context(request:Request){
 const token=bearerTokenFromRequest(request);
 if(!token)throw new KhposAuthError("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);
 const params=new URL(request.url).searchParams;
 const org=params.get("organisationId"),portfolio=params.get("portfolioId");
 const filter=params.get("filter")??"active",page=Number(params.get("page")??1),size=Number(params.get("size")??20);
 if(!["all","active","submitted","verified"].includes(filter)||!Number.isSafeInteger(page)||page<1||page>2147483647||![20,50,100].includes(size))throw new KhposAuthError("Invalid supervision page.",400);
 if((org!==null&&!uuid.test(org))||(portfolio!==null&&!uuid.test(portfolio)))throw new KhposAuthError("Invalid campus selection.",400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new KhposAuthError("School supervision is unavailable.",503);
 return {user,org,portfolio,filter,page,size,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
type Context=Awaited<ReturnType<typeof context>>;
async function snapshot(c:Context,portfolio=c.portfolio){
 const {data,error}=await c.db.rpc("kaec_hq_kns_supervision_snapshot",{p_actor:c.user.id,p_email:c.user.email,p_org:c.org,p_portfolio:portfolio,p_filter:c.filter,p_page:c.page,p_size:c.size});
 if(error){if(error.code==="42501")return reply({ok:false,error:"Campus supervision is outside your assignment."},403);
 console.error("[kns-supervision-snapshot]",error.code);return reply({ok:false,error:"Campus supervision could not load."},503);}
 return reply({ok:true,snapshot:data});
}
function failure(error:unknown){
 if(error instanceof KhposAuthError)return reply({ok:false,error:error.message},error.status);
 if(error instanceof SyntaxError)return reply({ok:false,error:"Invalid JSON."},400);
 console.error("[kns-supervision]",error);return reply({ok:false,error:"School supervision is temporarily unavailable."},503);
}
export async function GET(request:Request){try{return await snapshot(await context(request));}catch(error){return failure(error);}}
export async function POST(request:Request){
 try{
  const c=await context(request);
  const raw=await request.text();
  if(raw.length>8000)return reply({ok:false,error:"Request is too large."},413);
  const body:unknown=JSON.parse(raw);
  if(!body||typeof body!=="object"||Array.isArray(body))return reply({ok:false,error:"Invalid action."},400);
  const payload=body as Record<string,unknown>;
  const portfolio=payload.portfolioId;
  if(typeof portfolio!=="string"||!uuid.test(portfolio))return reply({ok:false,error:"Select a campus."},400);
  const {error}=await c.db.rpc("kaec_hq_kns_supervision_action",{p_actor:c.user.id,p_email:c.user.email,p_org:c.org,p_input:payload,p_aal:c.user.aal});
  if(error){if(error.code==="42501")return reply({ok:false,error:error.message},403);
  if(error.code==="P0001")return reply({ok:false,error:error.message},409);
  console.error("[kns-supervision-action]",error.code);return reply({ok:false,error:"Action could not be saved. Check the details and retry."},400);}
  return await snapshot(c,portfolio);
 }catch(error){return failure(error);}
}
