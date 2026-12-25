import {NextResponse} from "next/server";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {bearerTokenFromRequest,verifyKhposAccessToken,KhposAuthError} from "@/lib/khpos/auth";
import {requireHqCompoundingAccess,HqError} from "@/lib/khpos/hq";
import {MODULES,isKind,monthValid,monthBounds,subjectKey,uuid,validateInput,type Kind,type ReviewRow} from "@/lib/khpos/hq-compounding";
import {validateCashReview,lagosToday,type CashReview} from "@/lib/khpos/hq-cash-review";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const cols="id,kind,subject,owner_id,input,due_on,created_by,created_at,status,reviewed_by,reviewed_at,review_note";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function context(request:Request,kind:Kind,write=false){
 const token=bearerTokenFromRequest(request);if(!token)throw new KhposAuthError("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);await requireHqCompoundingAccess(user,MODULES[kind].scope,write);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new HqError("Review storage unavailable.",503);
 return {user,db:createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
function fail(e:unknown){if(e instanceof HqError||e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);return reply({ok:false,error:"Management review unavailable."},503);}
async function monthActual(db:SupabaseClient,month:string){
 const {start,end}=monthBounds(month);
 if(end>=lagosToday())return {status:"Month not closed",id:null,allocations:null};
 const {data,error}=await db.from("kaec_hq_cash_reviews").select("id,input,created_by,created_at,status,reviewed_by,reviewed_at,review_note")
 .eq("as_of",end).eq("input->>periodStart",start).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
 if(error)throw new HqError("Actuals reconciliation could not be checked.",503);
 if(!data)return {status:"Missing exact full-month cash review",id:null,allocations:null};
 const row=data as CashReview;
 if(row.status!=="verified"||!row.reviewed_by||row.reviewed_by===row.created_by)return {status:"Latest full-month cash review is not verified",id:row.id,allocations:null};
 try{const input=validateCashReview(row.input);if(input.asOf!==end||input.periodStart!==start||!input.allocations)return {status:"Verified cash review has no matching allocation",id:row.id,allocations:null};return {status:"Verified exact-month actuals",id:row.id,allocations:input.allocations};}
 catch{return {status:"Actuals failed validation",id:row.id,allocations:null};}
}
async function options(db:SupabaseClient,kind:Kind){
 if(kind==="investment"){
  const {data,error}=await db.from("kaec_hq_capital_reviews").select("id,input").eq("status","advanced").order("reviewed_at",{ascending:false}).limit(200);
  if(error)throw new HqError("Capital proposals unavailable.",503);
  return (data??[]).map(r=>({id:String(r.id),label:String(r.input?.title??r.id)}));
 }
 if(kind==="independence"){
  const {data,error}=await db.from("kaec_hq_kns_portfolios").select("id,organisation_id,campus_id").eq("active",true).limit(200);
  if(error)throw new HqError("Registered campuses unavailable.",503);
  const rows=data??[];if(!rows.length)return [];
  const {data:campuses,error:ce}=await db.from("khpos_ops_campuses").select("id,name").in("id",rows.map(r=>r.campus_id));
  if(ce)throw new HqError("Campus names unavailable.",503);
  return rows.map(r=>({id:String(r.id),label:String(campuses?.find(c=>c.id===r.campus_id)?.name??r.id)}));
 }
 return [];
}
export async function GET(request:Request){
 try{
  const q=new URL(request.url).searchParams,kind=q.get("kind"),month=q.get("month")??lagosToday().slice(0,7),raw=q.get("page")??"0",history=q.get("history")==="1";
  if(!isKind(kind)||!monthValid(month)||!/^\d{1,4}$/.test(raw)||Number(raw)>1000)return reply({ok:false,error:"Invalid review filter."},400);
  const {db}=await context(request,kind);const page=Number(raw);
  let query=db.from(history?"kaec_hq_compounding_reviews":"kaec_hq_compounding_current").select(cols).eq("kind",kind);
  if(kind==="budget")query=query.like("subject",month+":%");
  const scopeKinds=(Object.keys(MODULES) as Kind[]).filter(k=>MODULES[k].scope===MODULES[kind].scope);
  const horizon=new Date(Date.now()+3600000+7*86400000).toISOString().slice(0,10);
  const [result,pending,actual,choices,attention,scopePending]=await Promise.all([
   query.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*20,page*20+20),
   db.from("kaec_hq_compounding_reviews").select("id",{count:"exact",head:true}).eq("kind",kind).eq("status","submitted"),
   kind==="budget"?monthActual(db,month):Promise.resolve(null),options(db,kind),
   db.from("kaec_hq_compounding_current").select("kind,subject,due_on,status,owner_id").in("kind",scopeKinds).not("due_on","is",null).lte("due_on",horizon).order("due_on",{ascending:true}).limit(15),
   db.from("kaec_hq_compounding_reviews").select("id",{count:"exact",head:true}).in("kind",scopeKinds).eq("status","submitted")]);
  if(result.error||pending.error||attention.error||scopePending.error)throw new HqError("Review register could not be loaded.",503);
  const rows=(result.data??[]) as ReviewRow[];
  return reply({ok:true,rows:rows.slice(0,20),hasMore:rows.length>20,page,pending:pending.count,actual,choices,attention:attention.data??[],scopePending:scopePending.count});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 try{
  if(Number(request.headers.get("content-length")??0)>22000)return reply({ok:false,error:"Request too large."},413);
  const raw=await request.text();if(raw.length>22000)return reply({ok:false,error:"Request too large."},413);
  let body:Record<string,unknown>;try{const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v))throw new Error();body=v;}catch{return reply({ok:false,error:"Invalid request."},400);}
  const kind=body.kind;if(!isKind(kind))return reply({ok:false,error:"Invalid review type."},400);
  const {user,db}=await context(request,kind,true);
  if(body.action==="submit"){
   if(!uuid(body.ownerId))return reply({ok:false,error:"Select an accountable owner."},400);
   let input;try{input=validateInput(kind,body.input);}catch(e){return reply({ok:false,error:e instanceof Error?e.message:"Invalid review."},400);}
   const {data:member,error:me}=await db.from("kaec_hq_members").select("user_id").eq("user_id",body.ownerId).eq("status","active").maybeSingle();
   if(me||!member)return reply({ok:false,error:"Select an active accountable owner."},400);
   const {error}=await db.from("kaec_hq_compounding_reviews").insert({kind,subject:subjectKey(kind,input),owner_id:body.ownerId,input,due_on:input.due??null,created_by:user.id,linked_capital_id:kind==="investment"?input.proposal:null,linked_campus_id:kind==="independence"?input.campus:null});
   if(error)return reply({ok:false,error:"Could not submit. Check the active linked record, pending version or frozen budget baseline."},409);
   return reply({ok:true},201);
  }
  if(body.action==="review"){
   if(!uuid(body.id)||(body.decision!=="verified"&&body.decision!=="returned")||typeof body.note!=="string"||body.note.trim().length<15||body.note.trim().length>1500)return reply({ok:false,error:"Choose a valid decision and provide 15–1500 characters of evidence."},400);
   const {data,error}=await db.from("kaec_hq_compounding_reviews").update({status:body.decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),review_note:body.note.trim()}).eq("id",body.id).eq("kind",kind).eq("status","submitted").neq("owner_id",user.id).neq("created_by",user.id).select("id").maybeSingle();
   if(error||!data)return reply({ok:false,error:"Review unavailable. A separate authorised reviewer and valid source are required."},409);
   return reply({ok:true});
  }
  return reply({ok:false,error:"Invalid action."},400);
 }catch(e){return fail(e);}
}
