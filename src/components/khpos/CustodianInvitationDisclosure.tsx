"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown } from "lucide-react";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

const CustodianSuccessionPanel = dynamic(
  () => import("./CustodianSuccessionPanel").then(module => module.CustodianSuccessionPanel),
  { loading: () => <LoadingScreen inline message="Loading invitation options…" /> },
);

export function CustodianInvitationDisclosure() {
  const [opened, setOpened] = useState(false);

  return (
    <details
      className="group min-w-0 rounded-2xl border border-white/15 bg-white/5 px-4 text-sm text-white sm:px-5"
      onToggle={event => { if (event.currentTarget.open) setOpened(true); }}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-bold text-mint-300 [&::-webkit-details-marker]:hidden">
        Accept a School Custodian invitation <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      {opened && <div className="border-t border-white/10 py-4"><CustodianSuccessionPanel scope="candidate" /></div>}
    </details>
  );
}
