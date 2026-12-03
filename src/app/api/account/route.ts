import { NextResponse } from "next/server";
import { isFutureIssuedJwtMessage, retryFutureIssuedJwtTask } from "@/lib/khpos/ops/retry-transient-auth";
import {
  bearerTokenFromRequest,
  KhposAuthError,
  verifyKhposAccessToken,
} from "@/lib/khpos/auth";
import {
  getUserPartnerships,
  KhposPartnershipError,
} from "@/lib/khpos/partnership";
import { getKhposPlatformAccess } from "@/lib/khpos/platform-admin";
import { listAssessmentsForEmail } from "@/lib/storage";
import { filterKshcOwnedAssessments, KSHC_SESSION_COOKIE, listKshcLeadershipReports } from "@/lib/kshc-access";

export async function GET(request: Request) {
  try {
    const token = bearerTokenFromRequest(request);
    if (!token) throw new KhposAuthError("Sign in to continue.", 401);
    const view = new URL(request.url).searchParams.get("view");
    const user = await verifyKhposAccessToken(token, { retryTemporaryFailure: view === "schools" });
    const { partnerships, platformAdmin, visibleAssessments, sharedReports } =
      await retryFutureIssuedJwtTask(async () => {
        if (view === "admin") return { partnerships: [], platformAdmin: await getKhposPlatformAccess(user.id), visibleAssessments: [], sharedReports: [] };
        const partnerships = await getUserPartnerships(user.id);
        if (view === "schools") return { partnerships, platformAdmin: null, visibleAssessments: [], sharedReports: [] };
        const [platformAdmin, assessments, linkedReports] = await Promise.all([
          getKhposPlatformAccess(user.id),
          listAssessmentsForEmail(user.email),
          listKshcLeadershipReports(user.id, partnerships),
        ]);
        const visibleAssessments = await filterKshcOwnedAssessments(user.id, partnerships, assessments);
        const visibleIds = new Set(visibleAssessments.map(assessment => assessment.id));
        return { partnerships, platformAdmin, visibleAssessments, sharedReports: linkedReports.filter(report => !visibleIds.has(report.id)) };
      });
    const response = NextResponse.json(
      { ok: true, account: { email: user.email }, partnerships, platformAdmin, assessments: visibleAssessments, sharedReports },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    response.cookies.set(KSHC_SESSION_COOKIE, token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 3600,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && isFutureIssuedJwtMessage(error.message)) {
      console.warn("[kshc][account] Supabase token clock-validation failure");
      return NextResponse.json(
        { ok: false, error: "Supabase is temporarily rejecting fresh sessions. Your account is safe. Please try opening your account again. If it persists, contact KAEC support." },
        { status: 503, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const status =
      error instanceof KhposAuthError || error instanceof KhposPartnershipError
        ? error.status
        : 500;
    const message = error instanceof Error ? error.message : "Account could not be loaded.";
    return NextResponse.json(
      { ok: false, error: message },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
