import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RolePlaybookLibrary } from "@/components/khpos/RolePlaybookLibrary";
import Link from "next/link";
import { InstitutionalLibrary } from "@/components/khpos/ops/InstitutionalLibrary";
import { libraryNavigationKey } from "@/lib/khpos/ops/library-navigation";
import { UUID_RE } from "@/lib/http";

export const metadata: Metadata = {
  title: "School library · KHP-OS",
  robots: { index: false, follow: false },
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function KhposOperationsLibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ organisationId: string }>;
  searchParams: Promise<{
    tab?: string | string[];
    q?: string | string[];
    critical?: string | string[];
    edit?: string | string[];
    process?: string | string[];
  }>;
}) {
  const { organisationId } = await params;
  if (!UUID_RE.test(organisationId)) notFound();

  const query = await searchParams;
  const requestedTab = first(query.tab);
  if (requestedTab === "playbooks") return <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6"><Link href={`/khpos/${organisationId}/library`} className="inline-block text-sm font-semibold text-emerald-800 underline">Back to school library</Link><RolePlaybookLibrary scope={organisationId} compact/></main>;
  const initialTab =
    requestedTab === "processes" || requestedTab === "tools"
      ? requestedTab
      : "policies";
  const initialQuery = (first(query.q) ?? "").trim().slice(0, 120);
  const initialCriticalOnly = first(query.critical) === "missing";
  const requestedProcess = first(query.process) ?? "";
  const initialProcessId = UUID_RE.test(requestedProcess)
    ? requestedProcess
    : "";
  const initialEditId = first(query.edit) ?? "";

  return (
    <InstitutionalLibrary
      key={libraryNavigationKey(
        organisationId,
        initialTab,
        initialQuery,
        initialCriticalOnly,
        initialEditId,
        initialProcessId,
      )}
      organisationId={organisationId}
      initialTab={initialTab}
      initialQuery={initialQuery}
      initialCriticalOnly={initialCriticalOnly}
      initialEditId={initialEditId}
      initialProcessId={initialProcessId}
    />
  );
}
