import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest, verifyKhposAccessToken, KhposAuthError} from "@/lib/khpos/auth";
import {requireHqFinanceAccess, HqError} from "@/lib/khpos/hq";
import {validateCashReview} from "@/lib/khpos/hq-cash-review";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function reply(body: unknown,status=200) {
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}
async function context(request: Request, write=false) {
  const token = bearerTokenFromRequest(request);
  if (!token) throw new KhposAuthError("Sign in to continue.",401);
  const user = await verifyKhposAccessToken(token);
  await requireHqFinanceAccess(user,write);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HqError("Cash review storage unavailable.",503);
  return {user,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
function failure(error: unknown) {
  if (error instanceof HqError || error instanceof KhposAuthError) return reply({ok:false,error:error.message},error.status);
  return reply({ok:false,error:"Cash review service unavailable."},503);
}
const columns="id,input,created_by,created_at,status,reviewed_by,reviewed_at,review_note";
export async function GET(request:Request) {
  try {
    const {db}=await context(request);
    const {data,error}=await db.from("kaec_hq_cash_reviews").select(columns).order("as_of",{ascending:false}).order("created_at",{ascending:false}).limit(20);
    if (error) throw new HqError("Cash review storage could not be loaded.",503);
    return reply({ok:true,reviews:data});
  } catch(e) { return failure(e); }
}
export async function POST(request:Request) {
  try {
    const {db,user}=await context(request,true);
    if (Number(request.headers.get("content-length")??0)>16000) return reply({ok:false,error:"Request too large."},413);
    const raw=await request.text();
    if (raw.length>16000) return reply({ok:false,error:"Request too large."},413);
    let body: Record<string,unknown>;
    try { const value=JSON.parse(raw); if (!value || typeof value!=="object" || Array.isArray(value)) throw new Error(); body=value; }
    catch { return reply({ok:false,error:"Invalid request."},400); }
    if (body.action==="submit") {
      let input;
      try { input=validateCashReview(body.input); }
      catch(e) {return reply({ok:false,error:e instanceof Error?e.message:"Invalid cash review."},400);}
      const {data,error}=await db.from("kaec_hq_cash_reviews").insert({as_of:input.asOf,input,created_by:user.id}).select(columns).single();
      if (error) throw new HqError("Cash review could not be saved.",503);
      return reply({ok:true,review:data},201);
    }
    if (body.action==="review") {
      if (typeof body.id!=="string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)
       || (body.decision!=="verified" && body.decision!=="returned") || typeof body.note!=="string"
       || body.note.trim().length<15 || body.note.length>1000) return reply({ok:false,error:"Choose a decision and enter supporting evidence."},400);
      const {data,error}=await db.from("kaec_hq_cash_reviews")
        .update({status:body.decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),review_note:body.note.trim()})
        .eq("id",body.id).eq("status","submitted").neq("created_by",user.id).select(columns).maybeSingle();
      if (error) throw new HqError("Review decision could not be saved.",503);
      if (!data) return reply({ok:false,error:"Review unavailable. A different authorised reviewer must decide a pending submission."},409);
      return reply({ok:true,review:data});
    }
    return reply({ok:false,error:"Invalid action."},400);
  } catch(e) { return failure(e); }
}
