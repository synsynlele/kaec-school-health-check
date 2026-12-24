import { feeSummaryReceipt } from "@/lib/khpos/ops/fee-summary-receipt";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

const input = z.object({
  workspace: z.uuid(),
  parentId: z.uuid(),
  parents: z.array(z.object({school:z.uuid(),parent:z.uuid()}).strict()).max(30),
  receipt: z.boolean().optional(),
  learners: z.array(z.object({ id: z.uuid(), school: z.uuid().nullable(), learner: z.uuid().nullable() }).strict().refine(row => (row.school===null)===(row.learner===null))).min(1).max(30),
}).strict();

const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const guardedSummary = z.object({
  id:z.uuid(), schoolId:z.uuid(), school:z.string().min(1), name:z.string().min(1),
  admission:z.string().nullable().optional(), through:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total:amount, paid:amount, outstanding:amount, otherPaid:z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER),
  terms:z.array(z.object({term:z.string(),session:z.string(),total:amount,paid:amount,outstanding:amount})).optional(),
  enrolledTerm:z.string().nullable().optional(), enrolledSession:z.string().nullable().optional(),
});

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const key = process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
  const expected = Buffer.from("Bearer " + key);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (!key || key.length < 32 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: "Unavailable." }, { status: 403, headers });
  }
  if (request.headers.get("x-khpos-fee-scope")!=="parent-learner-v1") return Response.json(null,{status:400,headers});
  const raw = await request.text();
  if (raw.length > 8192) return Response.json({ error: "Request too large." }, { status: 413, headers });
  const parsed = input.safeParse(await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400, headers });
  if (parsed.data.receipt && parsed.data.learners.length!==1) return Response.json(null, { status:400, headers });
  try {
    const db=rosterServiceClient();
    const { data, error } = await db.rpc("khpos_parent_fee_totals_guarded", {
      p_workspace: parsed.data.workspace, p_parent: parsed.data.parentId, p_parents: parsed.data.parents, p_learners: parsed.data.learners,
    });
    if (error) return Response.json(null,{status:error.code==="42501" ? (parsed.data.receipt?404:403) : 503, headers});
    const summaries=z.array(guardedSummary).safeParse(data);
    const expectedIds=new Set(parsed.data.learners.map(row=>row.id));
    if (!summaries.success || expectedIds.size!==parsed.data.learners.length || summaries.data.length!==expectedIds.size
      || summaries.data.some(row=>!expectedIds.delete(row.id)) || expectedIds.size) return Response.json(null,{status:parsed.data.receipt?404:503,headers});
    if (parsed.data.receipt) {
      const [summary]=summaries.data;
      const {data:branding,error:brandingError}=await db.from("khpos_receipt_branding").select("logo_data").eq("school_id",summary.schoolId).maybeSingle();
      if(brandingError) return Response.json(null,{status:503,headers});
        const pdf=await feeSummaryReceipt({...summary,admission:summary.admission??undefined},branding?.logo_data);
      const verifiedHeaders=new Headers(pdf.headers);
      verifiedHeaders.set("X-KHPOS-Fee-Scope","parent-learner-v1");
      return new Response(pdf.body,{status:pdf.status,headers:verifiedHeaders});
    }
    return Response.json({fees:summaries.data},{headers:{...headers,"X-KHPOS-Fee-Scope":"parent-learner-v1"}});
  } catch { return Response.json(null,{status:503,headers}); }
}
