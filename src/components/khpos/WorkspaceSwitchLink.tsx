"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { activeSchoolDoors, workspaceDoorMode } from "@/lib/khpos/workspace-doors";

type Doors = { ok?: boolean; hqAvailable?: boolean | null; partnerships?: Parameters<typeof activeSchoolDoors>[0] };
let lastCheck: { user: string; expires: number; result: Promise<boolean> } | undefined;

function canSwitch(user: string, token: string) {
  if (lastCheck?.user === user && lastCheck.expires > Date.now()) return lastCheck.result;
  const result = fetch("/api/account?view=workspaces", {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
  }).then(async response => {
    if (!response.ok) return false;
    const body = await response.json() as Doors;
    return body.ok === true && workspaceDoorMode(body.hqAvailable === true, activeSchoolDoors(body.partnerships ?? []).length) === "both";
  }).catch(() => false);
  lastCheck = { user, expires: Date.now() + 60000, result };
  return result;
}

export function WorkspaceSwitchLink({ compact = false }: { compact?: boolean }) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const client = createBrowserSupabaseClient();
    if (!client) return;
    let active = true;
    let changed = false;
    let checkVersion = 0;
    async function check(user?: string, token?: string) {
      const version = ++checkVersion;
      if (!user || !token) {
        lastCheck = undefined;
        if (active) setAllowed(false);
        return;
      }
      const hasBoth = await canSwitch(user, token);
      if (active && version === checkVersion) setAllowed(hasBoth);
    }
    void client.auth.getSession().then(({ data }) => {
      if (active && !changed) void check(data.session?.user.id, data.session?.access_token);
    }).catch(() => { if (active) setAllowed(false); });
    const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_OUT" && event !== "SIGNED_IN" && event !== "USER_UPDATED") return;
      changed = true;
      window.setTimeout(() => { if (active) void check(session?.user.id, session?.access_token); }, 0);
    });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, []);

  if (!allowed) return null;
  return <a href="/account?choose=workspace" aria-label="Switch workspace" title="Switch workspace"
    onClick={event => {
      if (!window.confirm("Switch workspace? Unsaved changes on this page could be lost.")) event.preventDefault();
    }}
    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 px-2.5 text-xs font-bold text-white hover:bg-white/10 ${compact ? "min-w-11" : ""}`}>
    <ArrowLeftRight className="size-4" aria-hidden="true" />{compact ? <span className="sr-only">Switch workspace</span> : "Switch workspace"}
  </a>;
}
