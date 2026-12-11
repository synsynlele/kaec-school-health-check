import type { KhposPartnerSnapshot } from "@/lib/khpos/partnership";

type Access = {
  status: number;
  body: {
    ok?: boolean;
    account?: { email: string };
    partnerships?: KhposPartnerSnapshot[];
    hqAvailable?: boolean | null;
    error?: string;
  };
};

let launchHandoff: { token: string; expires: number; access: Access } | undefined;

// Reuse the launch check only for the very next chooser navigation. The API
// and destination routes continue to enforce access independently.
export function handOffWorkspaceAccess(token: string, access: Access) {
  const handoff = { token, access, expires: Date.now() + 10000 };
  launchHandoff = handoff;
  setTimeout(() => { if (launchHandoff === handoff) launchHandoff = undefined; }, 10000);
}

export async function readWorkspaceAccess(token: string, view: "schools" | "workspaces", signal?: AbortSignal): Promise<Access> {
  const handoff = launchHandoff;
  launchHandoff = undefined;
  if (view === "workspaces" && handoff?.token === token && handoff.expires > Date.now()) return handoff.access;

  const response = await fetch(view === "schools" ? "/api/account?view=schools" : "/api/account?view=workspaces", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(32000),
  });
  return { status: response.status, body: await response.json() as Access["body"] };
}
