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
const imported = z.object({ receiptId: z.uuid(), ids: z.array(z.uuid()).max(25), inserted: z.number().int().nonnegative().max(25), received: z.number().int().nonnegative().max(25), acknowledged: z.boolean() });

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
    const scope = { p_actor: actorId, p_school: school.data, p_campus: campus, p_workspace: data };
    const pending = await db.rpc("khpos_parent_feedback_pending_sync", scope);
    if (pending.error) return json({ error: "Feedback sync is not available for this campus." }, pending.error.code === "42501" ? 403 : 503);
    let receipt;
    const resumed = pending.data !== null;
    if (resumed) {
      receipt = imported.parse(pending.data);
    } else {
      const exportReply = await bridge("export");
      if (!exportReply.ok) return json({ error: "The KSI feedback connection is unavailable." }, 503);
      const rows = batch.parse((await exportReply.json()).rows);
      const saved = await db.rpc("khpos_parent_feedback_receive_recorded", { ...scope, p_rows: rows });
      if (saved.error) return json({ error: "Feedback could not be saved." }, saved.error.code === "42501" ? 403 : 503);
      receipt = imported.parse(saved.data);
    }
    if (receipt.acknowledged) return json({ imported: receipt.inserted, acknowledged: true, receiptSaved: true, checkAgain: false });
    // Recheck authority immediately before speaking to KSI; no client can
    // provide a destination or acknowledgement IDs.
    const current = await db.rpc("khpos_parent_feedback_scope", { p_actor: actorId, p_school: school.data, p_campus: campus });
    if (current.error || current.data !== data) return json({ error: "Feedback was saved, but this campus is no longer authorised. An authorised operator can resume." }, 403);
    const acknowledged = await bridge("ack", receipt.ids).then(async (reply) => {
      if (!reply.ok) return false;
      // A retry already acknowledged by KSI legitimately returns zero.
      return z.object({ acknowledged: z.number().int().min(0).max(receipt.ids.length) }).safeParse(await reply.json()).success;
    }).catch(() => false);
    let finished = false;
    if (acknowledged) {
      const result = await db.rpc("khpos_parent_feedback_finish_sync", { ...scope, p_receipt: receipt.receiptId });
      finished = !result.error;
    }
    return json({ imported: resumed ? 0 : receipt.inserted, acknowledged: finished, receiptSaved: true,
      checkAgain: !finished || resumed || receipt.received === 25, resumed });
  } catch {
    return json({ error: "Feedback sync could not finish. Retry from the same campus." }, 503);
  }
}
