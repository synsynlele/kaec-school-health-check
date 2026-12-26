import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { bearerTokenFromRequest, KhposAuthError, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { UUID_RE } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const codes = ["NETWORK_GUARDIAN","SCHOOL_GUARDIAN","ACADEMIC_INSPECTOR","SKILL_INSPECTOR","SECTIONAL_PROMOTER","TEACHER"];
const metadata = "id,code,title,version,status,review_status,pdf_name,word_name,published_at";
type Scope = {codes:string[];canManage:boolean};
type Context = {params:Promise<{scope:string}>};
function reply(data:unknown,status=200){return NextResponse.json(data,{status,headers});}
function fail(message:string,status:number):never{throw new KhposAuthError(message,status);}
function service(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)fail("Playbook library is unavailable.",503);
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function authorise(request:Request,ctx:Context){
 const token=bearerTokenFromRequest(request);if(!token)fail("Sign in to continue.",401);
 const user=await verifyKhposAccessToken(token);
 const {scope}=await ctx.params; if(scope!=="hq"&&!UUID_RE.test(scope))fail("Workspace not found.",404);
 const org=scope==="hq"?null:scope,db=service();
 const args={p_actor:user.id,p_email:user.email,p_org:org};
 const {data,error}=await db.rpc("khpos_role_playbook_scope",args);
 if(error)fail(error.code==="42501"?"Your role is not authorised for this playbook library.":"Playbooks are temporarily unavailable.",error.code==="42501"?403:503);
 const access=data as Scope;
 if(!access||!Array.isArray(access.codes))fail("Playbook permissions unavailable.",503);
 return {user,org,db,access,args};
}
function failure(e:unknown){
 if(e instanceof KhposAuthError)return reply({ok:false,error:e.message},e.status);
 console.error("[role-playbooks]",e instanceof Error?e.name:"unknown");return reply({ok:false,error:"Playbook request could not be completed."},503);
}
export async function GET(request:Request,ctx:Context){
 try{
  const {user,db,access}=await authorise(request,ctx);
  const params=new URL(request.url).searchParams,id=params.get("id"),format=params.get("format");
  if(id){
   if(!UUID_RE.test(id))fail("Invalid playbook.",400);
   const result=await db.from("khpos_role_playbook_versions").select(metadata+(format?"":",reading_text")).eq("id",id).maybeSingle();
   if(result.error)fail("Playbook could not load.",503);
   // Supabase dynamic projection is intentionally narrowed here.
   const row=result.data as unknown as {code:string;status:string;pdf_name:string;word_name:string;reading_text?:string}|null;
   if(!row||!access.codes.includes(row.code)||(!access.canManage&&row.status!=="published"))fail("Playbook unavailable for this role.",404);
   if(!format)return reply({ok:true,playbook:row});
   if(format!=="pdf"&&format!=="docx")fail("Invalid file format.",400);
   const file=await db.from("khpos_role_playbook_files").select("data_base64").eq("version_id",id).eq("format",format).maybeSingle();
   if(file.error||!file.data)fail("File unavailable.",404);
   const name=(format==="pdf"?row.pdf_name:row.word_name).replace(/[^a-zA-Z0-9_.-]/g,"_");
   const bytes=Uint8Array.from(Buffer.from(file.data.data_base64,"base64"));
   return new Response(bytes,{headers:{...headers,"Content-Type":format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","Content-Disposition":'attachment; filename="'+name+'"'}});
  }
  if(!access.codes.length)return reply({ok:true,playbooks:[],canManage:false});
  let query=db.from("khpos_role_playbook_versions").select(metadata).in("code",access.codes).order("published_at",{ascending:false});
  if(!access.canManage)query=query.eq("status","published");
  const {data,error}=await query.limit(100);if(error)fail("Playbook library could not load.",503);
  const rows=(data??[]) as unknown as Array<{id:string}>;
  const a=rows.length?await db.from("khpos_role_playbook_acknowledgements").select("version_id,acknowledged_at").eq("user_id",user.id).in("version_id",rows.map(row=>row.id)):{data:[],error:null};
  if(a.error)fail("Acknowledgements could not load.",503);
  const acknowledged=new Map((a.data??[]).map(row=>[row.version_id,row.acknowledged_at]));
  return reply({ok:true,playbooks:rows.map(row=>({...row,acknowledgedAt:acknowledged.get(row.id)??null})),canManage:access.canManage});
 }catch(e){return failure(e);}
}
export async function POST(request:Request,ctx:Context){
 try{
  const {user,db,access,args,org}=await authorise(request,ctx);
  if(request.headers.get("content-type")?.includes("multipart/form-data")){
   if(org!==null||!access.canManage||user.aal!=="aal2")fail("Vision Custodian with MFA is required to publish.",403);
   if(Number(request.headers.get("content-length")??0)>3000000)fail("Files are too large.",413);
   const form=await request.formData(),code=String(form.get("code")??""),title=String(form.get("title")??"").trim(),version=String(form.get("version")??""),review=String(form.get("review")??"reference_draft"),reading=String(form.get("reading")??"").trim();
   const pdf=form.get("pdf"),word=form.get("word");
   if(!codes.includes(code)||title.length<3||title.length>180||!/^[0-9]{1,4}\.[0-9]{1,4}(\.[0-9]{1,4})?$/.test(version)||!["reference_draft","approved"].includes(review)||reading.length<1||reading.length>100000||!(pdf instanceof File)||!(word instanceof File)||!pdf.name.toLowerCase().endsWith(".pdf")||!word.name.toLowerCase().endsWith(".docx")||pdf.size>1300000||word.size>1300000||pdf.size<5||word.size<4)fail("Provide a valid role, version, reading text, PDF and Word file (each under 1.3 MB).",400);
   const p=Buffer.from(await pdf.arrayBuffer()),w=Buffer.from(await word.arrayBuffer());
   if(p.subarray(0,5).toString()!=="%PDF-"||w.subarray(0,4).toString("hex")!=="504b0304")fail("Invalid PDF or Word file.",400);
   const payload={p_actor:user.id,p_email:user.email,p_aal:user.aal,p_code:code,p_title:title,p_version:version,p_review:review,p_reading:reading,p_pdf_name:pdf.name.slice(0,180),p_word_name:word.name.slice(0,180),p_pdf:p.toString("base64"),p_word:w.toString("base64")};
   const {error}=await db.rpc("khpos_role_playbook_publish",payload);
   if(error)fail(error.code==="23505"?"This version already exists. Use a new version.":"Cannot publish this edition. Check permissions and details.",error.code==="23505"?409:400);
   return reply({ok:true});
  }
  const body=await request.json() as {action?:string;id?:string};
  if(body.action!=="acknowledge"||!body.id||!UUID_RE.test(body.id))fail("Invalid reading acknowledgement.",400);
  const {error}=await db.rpc("khpos_role_playbook_ack",{...args,p_version:body.id});
  if(error)fail("This playbook is no longer available for your role.",error.code==="42501"?403:503);
  return reply({ok:true});
 }catch(e){return failure(e);}
}
