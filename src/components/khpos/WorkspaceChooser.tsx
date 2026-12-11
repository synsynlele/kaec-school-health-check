import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LogOut } from "lucide-react";
import { ConnectedSchools, KaecHqMark } from "@/components/khpos/KaecHqEntrance";
import { SchoolIllustration } from "@/components/khpos/SchoolIllustration";
import type { KhposPartnerSnapshot } from "@/lib/khpos/partnership";

type Props = {
  schools: readonly KhposPartnerSnapshot[];
  accountEmail: string;
  busy: boolean;
  error: string;
  onSignOut: () => void;
};

const card = "group relative flex min-w-0 flex-col overflow-hidden rounded-[28px] border p-5 shadow-2xl sm:p-7";
const action = "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-black";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
const schoolCard = `${card} border-emerald-300/40 bg-gradient-to-br from-[#102c35] to-[#10203e]`;
const schoolAction = `${action} bg-emerald-200 text-emerald-950`;

function SchoolCardBody() {
  return <>
    <div className="flex items-center gap-3">
      <Image src="/khpos-icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl" />
      <p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-200">KHP-OS</p>
    </div>
    <div className="mt-4 flex h-32 items-center justify-center sm:h-40"><SchoolIllustration /></div>
    <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">School Operations</h2>
    <p className="mt-2 max-w-sm text-sm leading-6 text-emerald-50 sm:text-base">Run your school day. Open Today for attendance, teaching, finance and follow-up.</p>
  </>;
}

export function WorkspaceChooser({ schools, accountEmail, busy, error, onSignOut }: Props) {
  return <main className="min-h-screen bg-[#0b1025] px-4 py-6 text-white sm:px-8 sm:py-10" style={{ minHeight: "100dvh", backgroundImage: "radial-gradient(ellipse at 8% 0%, rgba(16,185,129,.12), transparent 48%), radial-gradient(ellipse at 92% 8%, rgba(79,70,229,.24), transparent 50%)" }}>
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[.18em] text-indigo-200">KAEC-NG secure account</p>
          <p className="mt-1 text-xl font-black">Welcome back</p>
          <p className="mt-1 break-all text-sm text-slate-300">{accountEmail}</p>
        </div>
        <button type="button" disabled={busy} onClick={onSignOut} className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20 ${focus}`}>
          <LogOut aria-hidden="true" className="size-4" /> {busy ? "Signing out…" : "Sign out"}
        </button>
      </header>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-300/40 bg-red-950 px-4 py-3 text-sm text-red-100">{error}</p>}
      <h1 className="mt-7 text-[clamp(1.85rem,5vw,3.4rem)] font-black leading-tight tracking-tight">Where are you working today?</h1>
      <div className="mt-5 grid gap-4 md:grid-cols-2 md:gap-6">
        {schools.length === 1 ? (
          <Link href={`/khpos/${schools[0].organisationId}/work`} prefetch={false} className={`${schoolCard} ${focus} hover:border-emerald-200`}>
            <SchoolCardBody />
            <div className="mt-auto pt-5"><span className={schoolAction}><span className="wrap-anywhere">Open {schools[0].name}</span><ArrowRight aria-hidden="true" className="size-5 shrink-0" /></span></div>
          </Link>
        ) : (
          <section className={schoolCard}>
            <SchoolCardBody />
            <div className="mt-auto grid gap-2 pt-5">{schools.map(school =>
              <Link key={school.organisationId} href={`/khpos/${school.organisationId}/work`} prefetch={false} className={`${schoolAction} ${focus} hover:bg-emerald-100`}>
                <span className="wrap-anywhere">Open {school.name}</span><ArrowRight aria-hidden="true" className="size-5 shrink-0" />
              </Link>)}</div>
          </section>
        )}
        <Link href="/khpos/hq" prefetch={false} className={`${card} ${focus} border-indigo-300/40 bg-gradient-to-br from-[#27215a] to-[#151633] hover:border-indigo-200`}>
          <div className="flex items-center gap-3">
            <KaecHqMark className="size-12" />
            <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-200">KAEC-NG</p>
          </div>
          <div className="mt-4 flex h-32 items-center justify-center sm:h-40 [&>svg]:h-full [&>svg]:w-full"><ConnectedSchools /></div>
          <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">KAEC HQ</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-indigo-100 sm:text-base">Support schools, follow up on assignments, and act on decisions that need you.</p>
          <div className="mt-auto pt-5"><span className={`${action} bg-amber-300 text-slate-950`}>Open KAEC HQ <ArrowRight aria-hidden="true" className="size-5 shrink-0" /></span></div>
        </Link>
      </div>
    </div>
  </main>;
}
