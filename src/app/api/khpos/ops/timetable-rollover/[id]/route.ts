import { z } from "zod";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => Response.json(data, {status, headers: {"Cache-Control":"private, no-store"}});
const pairing = { campus:z.uuid(), source:z.uuid(), target:z.uuid() };
const command = z.discriminatedUnion("action",[
  z.object({ action:z.literal("preview"), ...pairing }).strict(),
  z.object({ action:z.literal("copy"), ...pairing, request:z.uuid(), token:z.string().regex(/^[0-9a-f]{32}$/),
    ids:z.array(z.uuid()).min(1).max(25), confirmed:z.literal(true) }).strict(),
]);
async function context(request:Request, params:Promise<{id:string}>) {
  const token=bearerTokenFromRequest(request), school=z.uuid().safeParse((await params).id);
  if (!token || !school.success) return null;
  try { return { actor:(await verifyKhposAccessToken(token)).id, school:school.data }; }
  catch { return null; }
}
function databaseError(error:{code?:string;message?:string}) {
  if (error.code==="42501") return reply({error:"You are not currently authorised to prepare this campus timetable."},403);
  if (error.code==="22023") return reply({error:error.message ?? "Refresh the timetable preview."},409);
  return reply({error:"Timetable reuse could not finish. If copying, retry the same reviewed request."},503);
}
export async function GET(request:Request, {params}:{params:Promise<{id:string}>}) {
  const auth=await context(request,params);
  if (!auth) return reply({error:"Sign in to prepare the timetable."},401);
  try {
    const {data,error}=await rosterServiceClient().rpc("khpos_timetable_rollover_options",{p_actor:auth.actor,p_school:auth.school});
    return error ? databaseError(error) : reply({campuses:data});
  } catch { return reply({error:"Timetable reuse is unavailable."},503); }
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
  const auth=await context(request,params);
  if (!auth) return reply({error:"Sign in to prepare the timetable."},401);
  const input=await request.text().then(raw=>raw.length<=5000?command.safeParse(JSON.parse(raw)):null).catch(()=>null);
  if (!input?.success) return reply({error:"Choose an exact campus and two terms, then review the selected slots."},400);
  const cmd=input.data;
  const scope={p_actor:auth.actor,p_school:auth.school,p_campus:cmd.campus,p_source:cmd.source,p_target:cmd.target};
  try {
    const db=rosterServiceClient();
    const {data,error}=cmd.action==="preview"
      ? await db.rpc("khpos_timetable_rollover_preview",scope)
      : await db.rpc("khpos_timetable_rollover_apply",{...scope,p_request:cmd.request,p_token:cmd.token,p_ids:cmd.ids});
    return error ? databaseError(error) : reply({result:data});
  } catch { return reply({error:"Timetable reuse could not finish. If copying, retry the same reviewed request."},503); }
}
