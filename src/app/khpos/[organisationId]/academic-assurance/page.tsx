import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AcademicAssuranceWorkspace } from "@/components/khpos/ops/AcademicAssuranceWorkspace";
import { UUID_RE } from "@/lib/http";

export const metadata: Metadata = {
  title: "Assessment & Exams · KHP-OS",
  robots: { index: false, follow: false },
};

export default async function KhposOperationsAcademicAssurancePage({
  params,
  searchParams,
}: {
  params: Promise<{ organisationId: string }>;
  searchParams: Promise<{closeTerm?:string}>;
}) {
  const [{organisationId},{closeTerm}]=await Promise.all([params,searchParams]);
  if (!UUID_RE.test(organisationId)) notFound();

  return <AcademicAssuranceWorkspace organisationId={organisationId} initialCloseTerm={closeTerm && UUID_RE.test(closeTerm) ? closeTerm : undefined} />;
}
