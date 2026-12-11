"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { activeSchoolDoors, workspaceLaunchDestination } from "@/lib/khpos/workspace-doors";
import { handOffWorkspaceAccess, readWorkspaceAccess } from "@/lib/khpos/workspace-access-client";

export function WorkspaceLaunch({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [showSchool, setShowSchool] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    function finishAtSchool() {
      if (controller.signal.aborted) return;
      controller.abort();
      setShowSchool(true);
    }
    if (new URLSearchParams(window.location.search).get("entry") === "school") {
      finishAtSchool();
      return;
    }
    const client = createBrowserSupabaseClient();
    if (!client) {
      finishAtSchool();
      return;
    }
    // Bound the entire check, including session recovery on an unreliable connection.
    const timeout = window.setTimeout(finishAtSchool, 8000);
    void client.auth.getSession().then(async ({ data }) => {
      if (controller.signal.aborted) return;
      const token = data.session?.access_token;
      if (!token) return finishAtSchool();
      const access = await readWorkspaceAccess(token, "workspaces", controller.signal);
      if (controller.signal.aborted) return;
      if (access.status !== 200 || !access.body.ok || !access.body.account) return finishAtSchool();
      const destination = workspaceLaunchDestination(access.body.hqAvailable, activeSchoolDoors(access.body.partnerships ?? []).length);
      if (!destination) return finishAtSchool();
      clearTimeout(timeout);
      if (destination === "/account?choose=workspace") handOffWorkspaceAccess(token, access);
      router.replace(destination);
    }).catch(finishAtSchool);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [router]);

  return <>
    <noscript><style>{`[data-khpos-launch-loader]{display:none!important}[data-khpos-launch-school]{display:contents!important}`}</style></noscript>
    {!showSchool && <div data-khpos-launch-loader><LoadingScreen /></div>}
    <div data-khpos-launch-school hidden={!showSchool} style={{ display: showSchool ? "contents" : "none" }}>{children}</div>
  </>;
}
