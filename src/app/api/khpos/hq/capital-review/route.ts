import {NextResponse} from "next/server";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
import {requireHqFinanceAccess,HqError} from "@/lib/khpos/hq";
import {cashPlan,reviewReadiness,validateCashReview,type CashReview} from "@/lib/khpos/hq-cash-review";
import {missingCapitalCash,permittedCapitalDecision,screenCapital,uuid,validateCapitalInput,type CapitalCash,type CapitalRow} from "@/lib/khpos/hq-capital-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const columns="id,owner_id,input,created_by,created_at,status,reviewed_by,reviewed_at,review_note,review_screen,cash_review_id";
function reply(body:unknown,status=200){return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});}
async function context(request:Request,write=false){
 const token=bearerTokenFromRequest(request);
 if(!token)throw new KhposAuthError("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);
 await requireHqFinanceAccess(user,write);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new HqError("Capital review storage unavailable.",503);
 return {user,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
function failure(error:unknown){
 if(error instanceof HqError||error instanceof KhposAuthError)return reply({ok:false,error:error.message},error.status);
 return reply({ok:false,error:"Capital review service unavailable."},503);
}
async function currentCash(db:SupabaseClient):Promise<CapitalCash>{
 const {data,error}=await db.from("kaec_hq_cash_reviews")
  .select("id,input,created_by,created_at,status,reviewed_by,reviewed_at,review_note")
  .order("as_of",{ascending:false}).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
 if(error)throw new HqError("Cash review storage could not be checked.",503);
 if(!data)return missingCapitalCash;
 const row=data as CashReview;
 try {
  const input=validateCashReview(row.input);
  const status=reviewReadiness({...row,input});
  return {id:row.id,asOf:input.asOf,status,headroom:status==="Ready for review"?cashPlan(input).projectedHeadroom:status==="Below reserve"?0:null};
 }catch{return {id:row.id,asOf:null,status:"Unverified",headroom:null};}
}
async function activeOwners(db:SupabaseClient,ids:string[]){
 if(!ids.length)return new Set<string>();
 const {data,error}=await db.from("kaec_hq_members").select("user_id").in("user_id",[...new Set(ids)]).eq("status","active");
 if(error)throw new HqError("Accountable owners could not be checked.",503);
 return new Set((data??[]).map(row=>String(row.user_id)));
}
const PAGE_SIZE=25;
async function desk(db:SupabaseClient,page:number){
 const [pending,history,cash]=await Promise.all([
  db.from("kaec_hq_capital_reviews").select(columns).eq("status","submitted").order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE),
  db.from("kaec_hq_capital_reviews").select(columns).neq("status","submitted").order("reviewed_at",{ascending:false}).limit(20),
  currentCash(db),
 ]);
 if(pending.error||history.error)throw new HqError("Capital review register could not be loaded.",503);
 const queue=(pending.data??[]) as CapitalRow[],past=(history.data??[]) as CapitalRow[];
 const rows=queue.slice(0,PAGE_SIZE);
 const live=await activeOwners(db,rows.map(row=>row.owner_id));
 const rank={"Escalate essential":0,"Ready for review":1,"Input needed":2,"Hold":3};
 const proposals=rows.map(row=>({...row,screen:screenCapital(row.input,cash,live.has(row.owner_id))}))
   .sort((a,b)=>rank[a.screen.verdict]-rank[b.screen.verdict]||(b.screen.score??-1)-(a.screen.score??-1));
 return {proposals,history:past,cash,page,hasMore:queue.length>PAGE_SIZE};
}
export async function GET(request:Request){
 try{const {db}=await context(request);const raw=new URL(request.url).searchParams.get("page")??"0";
  if(!/^\d{1,4}$/.test(raw)||Number(raw)>1000)return reply({ok:false,error:"Invalid queue page."},400);
  return reply({ok:true,desk:await desk(db,Number(raw))});}
 catch(e){return failure(e);}
}
export async function POST(request:Request){
 try{
  const {user,db}=await context(request,true);
  if(Number(request.headers.get("content-length")??0)>16000)return reply({ok:false,error:"Request too large."},413);
  const raw=await request.text();
  if(raw.length>16000)return reply({ok:false,error:"Request too large."},413);
  let body:Record<string,unknown>;
  try{const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v))throw new Error();body=v;}
  catch{return reply({ok:false,error:"Invalid request."},400);}
  if(body.action==="submit"){
   let input;
   try{input=validateCapitalInput(body.input);}
   catch(e){return reply({ok:false,error:e instanceof Error?e.message:"Invalid proposal."},400);}
   if(!(await activeOwners(db,[input.ownerId])).has(input.ownerId))return reply({ok:false,error:"Select an active HQ accountable owner."},400);
   const {data,error}=await db.from("kaec_hq_capital_reviews").insert({input,owner_id:input.ownerId,created_by:user.id}).select("id").single();
   if(error)throw new HqError("Proposal could not be saved.",503);
   return reply({ok:true,id:data?.id},201);
  }
  if(body.action==="review"){
   if(!uuid(body.id)||typeof body.note!=="string"||body.note.trim().length<15||body.note.trim().length>1500)
     return reply({ok:false,error:"Select a proposal and provide decision evidence (15–1500 characters)."},400);
   const {data,error}=await db.from("kaec_hq_capital_reviews").select(columns).eq("id",body.id).maybeSingle();
   if(error)throw new HqError("Proposal could not be loaded.",503);
   if(!data)return reply({ok:false,error:"Proposal not found."},404);
   const row=data as CapitalRow;
   const [cash,owners]=await Promise.all([currentCash(db),activeOwners(db,[row.owner_id])]);
   const screen=screenCapital(row.input,cash,owners.has(row.owner_id));
   if(!permittedCapitalDecision(row,screen,user.id,body.decision))
     return reply({ok:false,error:"Decision not permitted. Use a different authorised reviewer, fresh financial evidence and cleared gates."},409);
   const {data:changed,error:writeError}=await db.from("kaec_hq_capital_reviews").update({
     status:body.decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),review_note:body.note.trim(),
     review_screen:screen,cash_review_id:cash.id,
    }).eq("id",body.id).eq("status","submitted").neq("created_by",user.id).neq("owner_id",user.id).select("id").maybeSingle();
   if(writeError)throw new HqError("Review decision could not be saved.",503);
   if(!changed)return reply({ok:false,error:"Proposal was already reviewed or is outside your review authority."},409);
   return reply({ok:true,id:changed.id});
  }
  return reply({ok:false,error:"Invalid action."},400);
 }catch(e){return failure(e);}
}
