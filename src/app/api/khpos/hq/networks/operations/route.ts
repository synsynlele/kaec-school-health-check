import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
import {requireFinancialHealthAccess,FinancialHealthError} from "@/lib/khpos/ops/school-financial-health";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function reply(value:unknown,status=200){return NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});}
export async function GET(request:Request){
 try{
  const token=bearerTokenFromRequest(request);if(!token)throw new KhposAuthError("Sign in to continue.",401);
  const user=await verifyKhposAccessToken(token),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw new KhposAuthError("Operational indicators unavailable.",503);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc("kaec_hq_operational_indicators",{p_actor:user.id,p_email:user.email});
  if(error){if(error.code==="42501")return reply({ok:false,error:"KNS network leadership required."},403);console.error("[network-operations]",error.code);return reply({ok:false,error:"Operational indicators could not load."},503);}
  const snapshot=data as {from:string;to:string;campuses:{schoolId:string;school:string}[]};
  // Only when explicitly requested; deduplicate by legal school, and reuse the existing finance authorisation.
  // Finance statements are organisation-wide, never presented as campus-level figures.
  const schools=[...new Map(snapshot.campuses.map(c=>[c.schoolId,c.school])).entries()];
  const financial:unknown[]=[];
  if(new URL(request.url).searchParams.get("finance")==="1"){
   for(let i=0;i<schools.length;i+=5){
    const batch=await Promise.all(schools.slice(i,i+5).map(async([schoolId,school])=>{
     try{
      await requireFinancialHealthAccess(schoolId,user.id);
      const {data:period,error:financeError}=await db.from("khpos_school_financial_periods")
       .select("period_start,period_end,fee_income,other_income,operating_expenses,cash_available,outstanding_fees,learner_count,approved_at")
       .eq("school_id",schoolId).eq("status","approved").order("period_end",{ascending:false}).limit(1).maybeSingle();
      if(financeError)return {schoolId,school,status:"unavailable"};
      return period?{schoolId,school,status:"approved",period}:{schoolId,school,status:"no_approved_period"};
     }catch(e){return {schoolId,school,status:e instanceof FinancialHealthError&&e.status===403?"restricted":"unavailable"};}
    }));
    financial.push(...batch);
   }
  }
  return reply({ok:true,snapshot:{...snapshot,financial}});
 }catch(e){if(e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);console.error("[network-operations]",e);return reply({ok:false,error:"Operational indicators unavailable."},503);}
}
