import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
import {requireHqFinanceAccess,HqError} from "@/lib/khpos/hq";
import {lagosToday,validCashDate} from "@/lib/khpos/hq-cash-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(body:unknown,status=200) {
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}
export async function GET(request:Request) {
  try {
    const token=bearerTokenFromRequest(request);
    if(!token) throw new KhposAuthError("Sign in to continue.",401);
    const user=await verifyKhposAccessToken(token);
    await requireHqFinanceAccess(user);
    const query=new URL(request.url).searchParams;
    const id=query.get("portfolio"),from=query.get("from"),to=query.get("to");
    if(id===null&&(from!==null||to!==null)) return reply({ok:false,error:"Select a campus."},400);
    if(id!==null&&(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      || !validCashDate(from) || !validCashDate(to) || from>to || to>lagosToday()
      || (Date.parse(to)-Date.parse(from))/86400000>92)) return reply({ok:false,error:"Select a valid campus and period of up to 93 days."},400);
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!url||!key) throw new HqError("Campus finance unavailable.",503);
    const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await db.rpc("kaec_hq_campus_finance_summary",{p_actor:user.id,p_email:user.email,p_portfolio:id,p_from:from,p_to:to});
    if(error){
      if(error.code==="42501")return reply({ok:false,error:"Campus finance outside your authorised scope."},403);
      if(error.code==="22023")return reply({ok:false,error:"Invalid reporting period."},400);
      return reply({ok:false,error:"Campus ledger summary could not be loaded."},503);
    }
    return reply({ok:true,data});
  }catch(e){
    if(e instanceof HqError||e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);
    return reply({ok:false,error:"Campus finance unavailable."},503);
  }
}
