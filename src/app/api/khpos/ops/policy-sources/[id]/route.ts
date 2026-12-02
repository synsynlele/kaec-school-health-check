import { randomUUID } from "node:crypto";
import { UUID_RE } from "@/lib/http";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const bucket="khpos-policy-sources", maxBytes=2*1024*1024;
const types={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"} as const;
function failure(message:string,status:number){return Response.json({error:message},{status,headers});}

export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params,query=new URL(request.url).searchParams,version=query.get("version"),source=query.get("download");
 if(!UUID_RE.test(id)||!version||!UUID_RE.test(version)||(source!==null&&!UUID_RE.test(source)))return failure("Invalid policy revision.",400);
 const token=bearerTokenFromRequest(request);if(!token)return failure("Sign in again.",401);
 try{
  const user=await verifyKhposAccessToken(token),db=rosterServiceClient();
  const {data,error}=await db.rpc("khpos_policy_sources_server",{p_actor:user.id,p_school:id,p_version:version,p_action:source?"download":"list",p_source:source});
  if(error)return failure("Policy source is unavailable.",error.code==="42501"?403:503);
  if(!source)return Response.json({sources:data},{headers});
  const result=await db.storage.from(bucket).download(data.path);
  if(result.error||!result.data)return failure("Source document unavailable.",404);
  const filename=String(data.name).replace(/[^a-zA-Z0-9_. -]/g,"_").slice(0,180);
  return new Response(result.data,{headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+filename+'"'}});
 }catch{return failure("Policy sources unavailable.",503);}
}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;
 const token=bearerTokenFromRequest(request);
 if(!token)return failure("Sign in again.",401);
 if(!UUID_RE.test(id))return failure("School unavailable.",404);
 const size=Number(request.headers.get("content-length")??0);
 if(size>maxBytes+16384)return failure("Choose a file no larger than 2 MB.",413);
 try{
  const user=await verifyKhposAccessToken(token),db=rosterServiceClient();
  const form=await request.formData(),version=form.get("version"),file=form.get("file");
  if(typeof version!=="string"||!UUID_RE.test(version)||!(file instanceof File)||file.size<1||file.size>maxBytes)return failure("Choose a valid PDF or Word document up to 2 MB.",400);
  const ext=file.name.toLowerCase().split(".").pop();
  if(ext!=="pdf"&&ext!=="docx")return failure("Only PDF and .docx documents are accepted.",400);
  const bytes=Buffer.from(await file.arrayBuffer());
  // Validate expected container signature; never render or execute uploaded contents.
  if(ext==="pdf"?!bytes.subarray(0,5).equals(Buffer.from("%PDF-")):!bytes.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04])))return failure("File content does not match its extension.",400);
  const {error:checkError}=await db.rpc("khpos_policy_sources_server",{p_actor:user.id,p_school:id,p_version:version,p_action:"check"});
  if(checkError)return failure(checkError.code==="42501"||checkError.code==="22023"?checkError.message:"Source upload unavailable.",checkError.code==="42501"?403:400);
  const source=randomUUID(),path=id+"/"+version+"/"+source;
  const type=types[ext],name=file.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,180);
  if(!name)return failure("Choose a named document.",400);
  const {error:uploadError}=await db.storage.from(bucket).upload(path,bytes,{contentType:type,upsert:false});
  if(uploadError)return failure("Source upload failed.",503);
  const {data,error}=await db.rpc("khpos_policy_sources_server",{p_actor:user.id,p_school:id,p_version:version,p_action:"add",p_source:source,p_file:{name,type,size:file.size}});
  if(error){
   // A clear database rejection permits cleanup. A transport exception is handled outside
   // without deleting an object whose registration may already have committed.
   if(error.code==="42501"||error.code==="22023"||error.code==="23514")await db.storage.from(bucket).remove([path]);
   return failure("Source could not be registered. Refresh the draft before retrying.",error.code==="42501"?403:503);
  }
  return Response.json({sources:data},{headers});
 }catch{return failure("Source upload unavailable.",503);}
}
