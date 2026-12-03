const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVER_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export type KhposAuthenticatorAssuranceLevel = "aal1" | "aal2";

export interface VerifiedKhposUser {
  id: string;
  email: string;
  aal: KhposAuthenticatorAssuranceLevel;
  provider: string | null;
}

export class KhposAuthError extends Error {
  constructor(
    message: string,
    public readonly status = 401,
  ) {
    super(message);
    this.name = "KhposAuthError";
  }
}

export function bearerTokenFromRequest(request: Request): string | null {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

function assuranceLevelFromVerifiedToken(
  accessToken: string,
): KhposAuthenticatorAssuranceLevel {
  try {
    const payloadPart = accessToken.split(".")[1];
    if (!payloadPart) return "aal1";
    const payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8"),
    ) as { aal?: string };
    return payload.aal === "aal2" ? "aal2" : "aal1";
  } catch {
    return "aal1";
  }
}

async function fetchVerifiedUser(accessToken: string, serviceKey: string, retryTemporaryFailure: boolean): Promise<Response> {
  const maxAttempts = retryTemporaryFailure ? 2 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 500));

    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(11000),
      });
      if (response.status === 429) break;
      if (response.status < 500) return response;
    } catch {
      // Network failures are retried only on the account entry path.
    }
  }

  throw new KhposAuthError("Sign-in is temporarily unavailable. Please try again shortly.", 503);
}

export async function verifyKhposAccessToken(
  accessToken: string,
  { retryTemporaryFailure = false }: { retryTemporaryFailure?: boolean } = {},
): Promise<VerifiedKhposUser> {
  if (!SUPABASE_URL || !SUPABASE_SERVER_KEY) {
    throw new KhposAuthError("KHP-OS authentication is not configured.", 503);
  }

  const response = await fetchVerifiedUser(accessToken, SUPABASE_SERVER_KEY, retryTemporaryFailure);

  if (!response.ok) {
    throw new KhposAuthError("Your session has expired. Sign in again.", 401);
  }

  const user = (await response.json()) as {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    app_metadata?: { provider?: string };
  };

  const email = user.email?.trim().toLowerCase();
  if (!user.id || !email || !user.email_confirmed_at) {
    throw new KhposAuthError("A verified email is required to use KHP-OS.", 403);
  }

  return {
    id: user.id,
    email,
    aal: assuranceLevelFromVerifiedToken(accessToken),
    provider: user.app_metadata?.provider ?? null,
  };
}
