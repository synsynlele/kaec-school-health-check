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
    return NextResponse.json({ directory: await saveFamilyParent(id, actor, input as Record<string, unknown>) }, { headers });
  } catch (error) { return failure(error); }
}
