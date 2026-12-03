import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { UUID_RE } from "@/lib/http";
import { bearerTokenFromRequest, KhposAuthError, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { teacherAttendance } from "@/lib/khpos/ops/teacher-attendance";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return json({ error: "School not found." }, 404);
  try {
    const token = bearerTokenFromRequest(request);
    if (!token) return json({ error: "Sign in first." }, 401);
    const user = await verifyKhposAccessToken(token);
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "Request too large." }, 413);
    const body = JSON.parse(raw);
    if (!body || !["list", "policy", "override", "review", "history"].includes(body.action) ||
        !body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
      return json({ error: "Choose a valid attendance action." }, 400);
    }
    if (body.action === "history") {
      const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) return json({error:"Attendance history is temporarily unavailable."},503);
      const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
      const {data,error}=await db.rpc("khpos_teacher_attendance_history_server",{p_actor:user.id,p_school:id,p_input:body.input});
      if (!error) return json({result:data});
      return json({error:error.code==="42501"?"You do not have access to this attendance record.":"Choose a valid attendance range or try again."},error.code==="42501"?403:/^(22|23)/.test(error.code)?400:503);
    }
    const { data, error } = await teacherAttendance(user.id, id, body.action, body.input);
    if (!error) return json({ result: data });
    if (error.code === "42501") return json({ error: "Only the School Guardian can manage these settings." }, 403);
    if (/^(22|23)/.test(error.code)) return json({ error: "Check the attendance settings and try again." }, 400);
    return json({ error: "Teacher attendance is temporarily unavailable." }, 503);
  } catch (error) {
    if (error instanceof KhposAuthError) return json({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return json({ error: "Enter a valid request." }, 400);
    return json({ error: "Teacher attendance is temporarily unavailable." }, 503);
  }
}
