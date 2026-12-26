import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Reference documents are collapsed wherever they appear in the corporate register. */
export function isHqReferenceRecord(recordType: string): boolean {
  return ["constitution", "policy", "playbook", "authority", "process", "procedure", "sop", "manual"].includes(recordType.trim().toLowerCase());
}

/** Use a native disclosure for keyboard, touch and screen reader access. */
export function HqReferenceCard({ collapsed, heading, children, className }: {
  collapsed: boolean;
  heading: ReactNode;
  children: ReactNode;
  className: string;
}) {
  if (!collapsed) return <article className={className}>{heading}{children}</article>;
  return <details className={className + " group/reference"}>
    <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 [&::-webkit-details-marker]:hidden">
      <div className="min-w-0 flex-1">{heading}</div>
      <ChevronDown aria-hidden="true" className="mt-1 size-5 shrink-0 text-slate-500 transition-transform group-open/reference:rotate-180"/>
    </summary>
    <div className="mt-3 border-t border-slate-100 pt-3">{children}</div>
  </details>;
}
