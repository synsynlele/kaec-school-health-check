"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { activeSchoolDoors, workspaceLaunchDestination } from "@/lib/khpos/workspace-doors";
import { handOffWorkspaceAccess, readWorkspaceAccess } from "@/lib/khpos/workspace-access-client";

export function WorkspaceLaunch() {
  const router = useRouter();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("entry") === "school") return;
    const client = createBrowserSupabaseClient();
    if (!client) return;
    const controller = new AbortController();
    void client.auth.getSession().then(async ({ data }) => {
      const token = data.session?.access_token;
      if (!token || controller.signal.aborted) return;
      const access = await readWorkspaceAccess(token, "workspaces", AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
      if (controller.signal.aborted || access.status !== 200 || !access.body.ok || !access.body.account) return;
      const destination = workspaceLaunchDestination(access.body.hqAvailable, activeSchoolDoors(access.body.partnerships ?? []).length);
      if (!destination) return;
      if (destination === "/account?choose=workspace") handOffWorkspaceAccess(token, access);
      router.replace(destination);
    }).catch(() => {
      // Leave the public entrance usable if session or access cannot be checked.
    });
    return () => controller.abort();
  }, [router]);
  return null;
}
