import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import { getFamilyDirectory } from "@/lib/khpos/ops/parents";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const source = z.object({id:z.uuid(),name:z.string().min(1).max(120),email:z.string().max(254).nullable(),phone:z.string().max(32).nullable(),alternatePhone:z.string().max(32).nullable(),
 preferredChannel:z.enum(["phone","whatsapp","email","in_person"]),linkedParentId:z.uuid().nullable(),
 links:z.array(z.object({learnerId:z.uuid(),linkedLearnerId:z.uuid().nullable(),relationship:z.enum(["mother","father","guardian","other"]),primaryContact:z.boolean(),emergencyContact:z.boolean()})).max(50)});
function trusted(token: string | null | undefined) {
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
 const expected=Buffer.from(key??""); const supplied=Buffer.from(token??"");
 return Boolean(key && key.length>=32 && expected.length===supplied.length && timingSafeEqual(expected,supplied));
}
async function fetchKsi(school:string,workspace:string,after?:string|null,parent?:string|null) {
 const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
 if(!key || key.length<32) throw new Error("Family connection is unavailable.");
 const endpoint=new URL("/api/integrations/khpos/family",process.env.KSI_ROSTER_URL || "https://www.ksi.name.ng");
 if(endpoint.protocol!=="https:") throw new Error("HTTPS required.");
 const response=await fetch(endpoint,{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),
 headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({action:"export",school,workspace,after,parent})});
 if(!response.ok) throw new Error("Ask your KSI school owner to approve family sharing and check the school pairing.");
 const body=await response.json();
 return z.array(source).max(50).parse(body.rows);
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
 try {
  const school=z.uuid().parse((await params).id);
  const raw=await request.text();
  if(raw.length>4096) return json({error:"Request too large."},413);
  const body=JSON.parse(raw);
  const token=bearerTokenFromRequest(request);
  const db=rosterServiceClient();
  if(body?.action==="pairCheck" || body?.action==="export" || body?.action==="staffExport") {
   if(!trusted(token)) return json({error:"Family connection unavailable."},403);
   const workspace=z.uuid().parse(body.workspace);
   if(body.action==="pairCheck") {
    const {data,error}=await db.rpc("khpos_family_pair_server",{p_school:school,p_workspace:workspace});
    return error || !data ? json({error:"School pairing unavailable."},403) : json({paired:true});
   }
   const after=z.uuid().nullish().parse(body.after)??null;
   if(body.action==="staffExport"){
    const {data,error}=await db.rpc("khpos_staff_export_server",{p_school:school,p_workspace:workspace,p_after:after});
    return error?json({error:"Staff sharing is unavailable."},403):json({rows:data});
   }
   const parent=z.uuid().nullish().parse(body.parent)??null;
   const {data,error}=await db.rpc("khpos_export_family_server",{p_school:school,p_workspace:workspace,p_after:after,p_parent:parent});
   if(error) return json({error:"Family sharing is unavailable."},error.code==="42501"?403:503);
   return json({rows:data});
  }
  if(!token) return json({error:"Sign in to manage families."},401);
  const actor=await verifyKhposAccessToken(token);
  if(body?.action==="staffSettings"||body?.action==="staffPreview"||body?.action==="staffLink"){
   const selection=z.object({enabled:z.boolean().optional(),after:z.uuid().nullish()}).parse(body);
   const {data:scope,error}=await db.rpc("khpos_staff_share_server",{p_actor:actor.id,p_school:school,p_enabled:body.action==="staffSettings"?selection.enabled??null:null});
   if(error)return json({error:error.message},403);
   if(body.action==="staffSettings")return json(scope);
   const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
   if(!key||key.length<32)return json({error:"Staff connection unavailable."},503);
   const endpoint=new URL("/api/integrations/khpos/family",process.env.KSI_ROSTER_URL||"https://www.ksi.name.ng");
   if(endpoint.protocol!=="https:")throw new Error("HTTPS required.");
   const response=await fetch(endpoint,{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({action:"staffExport",school,workspace:scope.workspace,after:selection.after})});
   if(!response.ok)return json({error:"Ask KSI leadership to approve staff sharing."},403);
   const payload=await response.json();
   const rows=z.array(z.object({id:z.uuid(),name:z.string(),email:z.string()})).max(50).parse(payload.rows);
   if(body.action==="staffLink"){const {data,error}=await db.rpc("khpos_staff_link_server",{p_actor:actor.id,p_school:school,p_workspace:scope.workspace,p_rows:rows});return error?json({error:error.message},403):json(data);}
   return json({rows,after:rows.length===50?rows[49].id:null});
  }
  const selection=z.discriminatedUnion("action",[
   z.object({action:z.literal("schedule"),campus:z.uuid(),enabled:z.boolean().optional()}),
   z.object({action:z.literal("settings"),campus:z.uuid(),enabled:z.boolean().optional()}),
   z.object({action:z.literal("preview"),campus:z.uuid(),after:z.uuid().nullish()}),
   z.object({action:z.literal("import"),campus:z.uuid(),parent:z.uuid(),target:z.uuid().nullish()})
  ]).parse(body);
  const {data:scope,error:scopeError}=await db.rpc("khpos_family_sync_scope_server",{p_actor:actor.id,p_school:school,p_campus:selection.campus,p_enabled:selection.action==="settings"?selection.enabled??null:null});
  if(scopeError) return json({error:scopeError.message},scopeError.code==="42501"?403:400);
  const workspace=z.uuid().parse(scope.workspace);
  if(selection.action==="settings") return json(scope);
  if(selection.action==="schedule"){if(selection.enabled===true)return json({error:"Automatic sync is disabled. Sync selected records instead."},400);const {data,error}=await db.rpc("khpos_registry_schedule_server",{p_actor:actor.id,p_school:school,p_campus:selection.campus,p_enabled:selection.enabled??null});return error?json({error:error.message},403):json(data);}
  const rows=await fetchKsi(school,workspace,selection.action==="preview"?selection.after:null,selection.action==="import"?selection.parent:null);
  if(selection.action==="preview") return json({rows,after:rows.length===50?rows[49].id:null});
  if(rows.length!==1 || rows[0].id!==selection.parent) return json({error:"Source parent is unavailable."},404);
  const {error}=await db.rpc("khpos_import_family_server",{p_actor:actor.id,p_school:school,p_campus:selection.campus,p_workspace:workspace,p_source:rows[0],p_target:selection.target??null});
  if(error) return json({error:error.message},error.code==="42501"?403:400);
  return json({synced:true,directory:await getFamilyDirectory(school,actor.id)});
 } catch(error) {
  return json({error:error instanceof Error?error.message:"Family sync failed."},400);
 }
}
