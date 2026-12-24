import { z } from "zod";
import { bearerTokenFromRequest, verifyKhposAccessToken } from "@/lib/khpos/auth";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime = "nodejs";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const receipt = z.object({ workspace: z.uuid(), body: z.string(), deliveredAt: z.string().nullable() });
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), campus: z.uuid(),
    after: z.object({ at: z.iso.datetime({ offset: true }), id: z.uuid() }).optional() }).strict(),
  z.object({ action: z.literal("reply"), campus: z.uuid(), feedback: z.uuid(),
    reply: z.string().trim().min(2).max(2000), confirmed: z.literal(true) }).strict(),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = bearerTokenFromRequest(request);
  if (!token) return json({ error: "Sign in to continue." }, 401);
  let actor: string;
  try { actor = (await verifyKhposAccessToken(token)).id; }
  catch { return json({ error: "Sign in to continue." }, 401); }
  const school = z.uuid().safeParse((await context.params).id);
  const input = await request.text().then((raw) => raw.length <= 14000
    ? command.safeParse(JSON.parse(raw)) : null).catch(() => null);
  if (!school.success || !input?.success) return json({ error: "Invalid feedback request." }, 400);
  try {
    const cmd = input.data;
    const db = rosterServiceClient();
    const scope = { p_actor: actor, p_school: school.data, p_campus: cmd.campus };
    if (cmd.action === "list") {
      const { data, error } = await db.rpc("khpos_parent_feedback_inbox", {
        ...scope, p_after_at: cmd.after?.at ?? null, p_after_id: cmd.after?.id ?? null,
      });
      return error ? json({ error: "Feedback inbox unavailable." }, error.code === "42501" ? 403 : 503) : json({ rows: data });
    }
    const key = process.env.KSI_PARENT_FEEDBACK_BRIDGE_KEY?.trim();
    const origin = process.env.KSI_PARENT_FEEDBACK_ORIGIN?.trim();
    if (!key || key.length < 32 || !origin) return json({ error: "KSI replies are not configured." }, 503);
    const endpoint = new URL("/api/integrations/khpos/parent-feedback", origin);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error();

    const source = { ...scope, p_source: cmd.feedback };
    const { data, error } = await db.rpc("khpos_parent_feedback_prepare_reply", { ...source, p_body: cmd.reply });
    if (error) return json({ error: error.code === "22023" ? "A different reply was already confirmed." : "Feedback reply unavailable." }, error.code === "42501" ? 403 : error.code === "22023" ? 409 : 503);
    const approved = receipt.parse(data);
    if (approved.deliveredAt) return json({ delivered: true });

    const current = await db.rpc("khpos_parent_feedback_scope", scope);
    if (current.error || current.data !== approved.workspace) return json({ error: "Reply approval is saved, but this campus is no longer authorised." }, 403);
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reply", workspace: approved.workspace, school: school.data,
        campus: cmd.campus, feedback: cmd.feedback, reply: approved.body }),
    });
    if (!response.ok) return json({ error: "KSI didn’t confirm delivery. The approved reply is saved; retry it unchanged after checking the sync." }, 503);
    z.object({ sentAt: z.iso.datetime({ offset: true }) }).parse(await response.json());
    const saved = await db.rpc("khpos_parent_feedback_finish_reply", { ...source, p_workspace: approved.workspace });
    if (saved.error) return json({ error: "KSI confirmed the reply, but the local receipt could not be saved. Retry the same reply." }, 503);
    return json({ delivered: true });
  } catch {
    return json({ error: "The feedback request could not finish. If sending a reply, retry it unchanged." }, 503);
  }
}
