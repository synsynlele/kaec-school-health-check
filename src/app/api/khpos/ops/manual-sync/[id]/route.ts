import { z } from "zod";
import { bearerTokenFromRequest, KhposAuthError, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { fetchRosterPage, rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const kind=z.enum(["roster","family"]);
const start=z.object({action:z.literal("start"),campus:z.uuid(),kind,runId:z.uuid(),sourceClass:z.uuid().optional(),classId:z.uuid().optional(),term:z.uuid().optional(),items:z.array(z.object({parent:z.uuid(),target:z.uuid().nullable()})).min(1).max(50).optional()});
const input=z.discriminatedUnion("action",[start,z.object({action:z.literal("list"),campus:z.uuid(),kind}),z.object({action:z.literal("stop"),campus:z.uuid(),kind,runId:z.uuid()}),z.object({action:z.literal("step"),campus:z.uuid(),kind,runId:z.uuid(),step:z.number().int().nonnegative()})]);
const planSchema=z.object({workspace:z.uuid(),sourceClass:z.uuid().nullable(),after:z.uuid().nullable(),parent:z.uuid().nullable(),target:z.uuid().nullable()});
const learnerRows=z.object({session:z.string().nullable(),learners:z.array(z.object({id:z.uuid(),name:z.string().nullable(),admission:z.string().nullable()})).max(50)});
const familyRows=z.array(z.object({id:z.uuid(),name:z.string().min(1).max(120),email:z.string().max(254).nullable(),phone:z.string().max(32).nullable(),alternatePhone:z.string().max(32).nullable(),preferredChannel:z.enum(["phone","whatsapp","email","in_person"]),linkedParentId:z.uuid().nullable(),links:z.array(z.object({learnerId:z.uuid(),linkedLearnerId:z.uuid().nullable(),relationship:z.enum(["mother","father","guardian","other"]),primaryContact:z.boolean(),emergencyContact:z.boolean()})).max(50)})).max(1);
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
class SyncError extends Error {constructor(public status:number,message:string){super(message);}}

// Browser callers never provide source rows, cursors or an arbitrary workspace.
// The service-only function derives the current authorised plan and commits it with the receipt.
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
 try {
  const school=z.uuid().parse((await params).id);
  const raw=await request.text();
  if(raw.length>16000)return reply({error:"Choose no more than 50 parents."},413);
  const selection=input.parse(JSON.parse(raw));
  const token=bearerTokenFromRequest(request);
  if(!token)return reply({error:"Sign in to manage manual sync."},401);
  const actor=await verifyKhposAccessToken(token);
  const db=rosterServiceClient();
  async function rpc(action:string,data:Record<string,unknown>) {
   const {data:result,error}=await db.rpc("khpos_manual_sync_server",{p_actor:actor.id,p_school:school,p_campus:selection.campus,p_kind:selection.kind,p_action:action,p_input:data});
   if(error) throw new SyncError(error.code==="42501"?403:error.code==="22023"?400:503,error.code==="42501"?"This manual sync is no longer authorised for this school, campus or pairing.":error.code==="22023"?"Review the selected records, class or term before continuing.":"Manual sync could not be confirmed. Check its saved status.");
   return result;
  }
  if(selection.action==="list")return reply({runs:await rpc("list",{})});
  if(selection.action==="start")return reply({run:await rpc("start",selection)});
  if(selection.action==="stop")return reply({run:await rpc("stop",{runId:selection.runId})});
  const ref={runId:selection.runId,step:selection.step};
  const prepared=await rpc("prepare",ref);
  if(prepared.replayed)return reply(prepared);
  const plan=planSchema.parse(prepared.plan);
  let payload:Record<string,unknown>;
  try {
   let response:Response;
   if(selection.kind==="roster") {
    if(!plan.sourceClass)throw new Error("No source class.");
    response=await fetchRosterPage({workspace:plan.workspace,classId:plan.sourceClass,after:plan.after});
   } else {
    const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
    if(!key||key.length<32||!plan.parent)throw new Error("No source parent.");
    const endpoint=new URL("/api/integrations/khpos/family",process.env.KSI_ROSTER_URL||"https://www.ksi.name.ng");
    if(endpoint.protocol!=="https:")throw new Error("HTTPS required.");
    response=await fetch(endpoint,{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({action:"export",school,workspace:plan.workspace,parent:plan.parent})});
   }
   if(!response.ok)return reply(await rpc("fail",{...ref,failure:response.status===403||response.status===401?"source_denied":"source_unavailable"}));
   const body=await response.json();
   if(selection.kind==="roster") { const page=learnerRows.parse(body.rows); payload={session:page.session,rows:page.learners}; }
   else payload={rows:familyRows.parse(body.rows)};
  } catch(error) {
   if(error instanceof SyncError)throw error;
   return reply(await rpc("fail",{...ref,failure:"source_unavailable"}));
  }
  try {return reply(await rpc("commit",{...ref,...payload}));}
  catch(error) {
   if(error instanceof SyncError&&error.status===403)throw error;
   // A database or transport failure may occur after commit. The backend's
   // fail action rechecks the step and returns a saved batch if already committed.
   return reply(await rpc("fail",{...ref,failure:"destination_failed"}));
  }
 } catch(error) {
  if(error instanceof KhposAuthError)return reply({error:error.message},error.status);
  if(error instanceof SyncError)return reply({error:error.message},error.status);
  if(error instanceof z.ZodError||error instanceof SyntaxError)return reply({error:"Choose valid manual sync settings."},400);
  return reply({error:"Manual sync could not be confirmed. Reload the saved run before retrying."},503);
 }
}
