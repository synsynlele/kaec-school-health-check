import { z } from "zod";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime = "nodejs";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const batch = z.array(z.object({
  id: z.uuid(), category: z.enum(["praise", "suggestion", "concern"]),
  body: z.string().min(10).max(2000), createdAt: z.iso.datetime({ offset: true }),
}).strict()).max(25);
const imported = z.object({ ids: z.array(z.uuid()).max(25), inserted: z.number().int().nonnegative().max(25) });

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = bearerTokenFromRequest(request);
  const school = z.uuid().safeParse((await context.params).id);
  if (!token || !school.success) return json({ campuses: [] }, 401);
  if (!process.env.KSI_PARENT_FEEDBACK_ORIGIN || (process.env.KSI_PARENT_FEEDBACK_BRIDGE_KEY?.trim().length ?? 0) < 32) {
    return json({ campuses: [] });
  }
  try {
    const actor = await verifyKhposAccessToken(token);
    const { data, error } = await rosterServiceClient().rpc("khpos_parent_feedback_controls", {
      p_actor: actor.id, p_school: school.data,
    });
    return error ? json({ campuses: [] }, 503) : json({ campuses: data });
  } catch {
    return json({ campuses: [] }, 503);
  }
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = bearerTokenFromRequest(request);
  if (!token) return json({ error: "Sign in to sync feedback." }, 401);
  let actorId: string;
  try { actorId = (await verifyKhposAccessToken(token)).id; }
  catch { return json({ error: "Sign in to sync feedback." }, 401); }
  const school = z.uuid().safeParse((await context.params).id);
  const selection = await request.text().then((raw) => {
    if (raw.length > 1024) return null;
    return z.object({ campus: z.uuid() }).strict().safeParse(JSON.parse(raw));
  }).catch(() => null);
  if (!school.success || !selection?.success) return json({ error: "Choose a valid campus." }, 400);
  const key = process.env.KSI_PARENT_FEEDBACK_BRIDGE_KEY?.trim();
  const origin = process.env.KSI_PARENT_FEEDBACK_ORIGIN?.trim();
  if (!key || key.length < 32 || !origin) return json({ error: "Parent feedback sync is not configured." }, 503);
  try {
    const campus = selection.data.campus;
    const db = rosterServiceClient();
    const { data, error } = await db.rpc("khpos_parent_feedback_scope", {
      p_actor: actorId, p_school: school.data, p_campus: campus,
    });
    if (error || !z.uuid().safeParse(data).success) return json({ error: "Feedback sync is not available for this campus." }, error?.code === "42501" ? 403 : 503);
    const endpoint = new URL("/api/integrations/khpos/parent-feedback", origin);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error();
    function bridge(action: string, ids?: string[]) {
      return fetch(endpoint, {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify({ action, workspace: data, school: school.data, campus, ids }),
      });
    }
    const exportReply = await bridge("export");
    if (!exportReply.ok) return json({ error: "The KSI feedback connection is unavailable." }, 503);
    const rows = batch.parse((await exportReply.json()).rows);
    async function respond(inserted: number, acknowledged: boolean) {
      const receipt = await db.rpc("khpos_parent_feedback_record_sync", {
        p_actor: actorId, p_school: school.data, p_campus: campus, p_workspace: data,
        p_inserted: inserted, p_received: rows.length, p_acknowledged: acknowledged,
      }).then((value) => !value.error, () => false);
      return json({ imported: inserted, acknowledged, receiptSaved: receipt, checkAgain: !acknowledged || rows.length === 25 });
    }
    if (!rows.length) return respond(0, true);
    const result = await db.rpc("khpos_parent_feedback_receive", {
      p_actor: actorId, p_school: school.data, p_campus: campus, p_workspace: data, p_rows: rows,
    });
    if (result.error) return json({ error: "Feedback could not be saved." }, result.error.code === "42501" ? 403 : 503);
    const receipt = imported.parse(result.data);
    const acknowledged = await bridge("ack", receipt.ids).then((reply) => reply.ok).catch(() => false);
    return respond(receipt.inserted, acknowledged);
  } catch {
    return json({ error: "Feedback sync could not finish. Retry from the same campus." }, 503);
  }
}
