import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
import { NextResponse } from "next/server";
import { UUID_RE } from "@/lib/http";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { getFamilyDirectory, saveFamilyParent } from "@/lib/khpos/ops/parents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };
async function access(request: Request, context: Context) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) throw new Error("Invalid school workspace.");
  const token = bearerTokenFromRequest(request);
  if (!token) throw new Error("Sign in to continue.");
  const user = await verifyKhposAccessToken(token);
  return { id, actor: user.id };
}
function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "Family directory operation failed.";
  return NextResponse.json({ error: message }, { status: /sign in/i.test(message) ? 401 : /membership|access required/i.test(message) ? 403 : 400, headers });
}
export async function GET(request: Request, context: Context) {
  try {
    const { id, actor } = await access(request, context);
    return NextResponse.json({ directory: await getFamilyDirectory(id, actor) }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request, context: Context) {
  try {
    const { id, actor } = await access(request, context);
    const raw = await request.text();
    if (raw.length > 30000) throw new Error("Parent record is too large.");
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid parent record.");
    const body=input as Record<string,unknown>;
    if(body.action==="messages"){
      if(typeof body.campus!=="string"||!UUID_RE.test(body.campus)||!["list","publish","withdraw"].includes(String(body.mode))||!body.input||typeof body.input!=="object")throw new Error("Choose a valid campus communication action.");
      const {data,error}=await rosterServiceClient().rpc("khpos_family_messages_server",{p_actor:actor,p_school:id,p_campus:body.campus,p_action:body.mode,p_input:body.input});
      if(error)throw new Error(error.message);
      return NextResponse.json({messages:data},{headers});
    }
    if(body.action==="caseContacts"){
      if(typeof body.caseId!=="string"||!UUID_RE.test(body.caseId)||!["progress","safeguarding"].includes(String(body.purpose)))throw new Error("Choose a valid case.");
      const {data,error}=await rosterServiceClient().rpc("khpos_case_family_contacts_server",{p_actor:actor,p_school:id,p_case:body.caseId,p_purpose:body.purpose});
      if(error)throw new Error(error.message);
      return NextResponse.json({contacts:data},{headers});
    }
    if(body.action==="attendanceConsent"){
      if(typeof body.parent!=="string"||!UUID_RE.test(body.parent)||typeof body.learner!=="string"||!UUID_RE.test(body.learner)||(body.enabled!==null&&typeof body.enabled!=="boolean"))throw new Error("Invalid attendance consent request.");
      if(body.enabled===true&&(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM))throw new Error("Email delivery is not configured. Contact school support.");
      const {data,error}=await rosterServiceClient().rpc("khpos_family_attendance_consent_server",{p_actor:actor,p_school:id,p_parent:body.parent,p_learner:body.learner,p_enabled:body.enabled});
      if(error)throw new Error(error.message);
      return NextResponse.json({enabled:data},{headers});
    }
    return NextResponse.json({ directory: await saveFamilyParent(id, actor, body) }, { headers });
  } catch (error) { return failure(error); }
}
