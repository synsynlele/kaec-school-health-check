import type { Metadata } from "next";
import Image from "next/image";
import { CustodianSuccessionPanel } from "@/components/khpos/CustodianSuccessionPanel";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, Building2, CalendarDays, ClipboardCheck, ChevronDown } from "lucide-react";

export const metadata: Metadata = {
  title: "KHP-OS | Run your school",
  description: "Manage attendance, teaching, exams and follow-up in one school workspace with KHP-OS by KAEC-NG.",
};

const todayExamples = [
  { icon: Building2, title: "School attendance" },
  { icon: CalendarDays, title: "Tests and exams" },
  { icon: ClipboardCheck, title: "Work that needs attention" },
];

const startingSteps = [
  "Take the free health check.",
  "Apply for a school partnership.",
  "Get access through your school after approval.",
];

function SchoolIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 360 180" className="h-auto w-full max-w-[320px]">
      <defs>
        <linearGradient id="entrance-halo" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#34d399" stopOpacity=".35" />
          <stop offset="1" stopColor="#2563eb" stopOpacity=".06" />
        </linearGradient>
        <linearGradient id="entrance-building" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#93c5fd" />
          <stop offset="1" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <path d="M50 153a130 130 0 0 1 260 0Z" fill="url(#entrance-halo)" />
      <path d="M23 155h314" stroke="#6ee7b7" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
      <rect x="72" y="90" width="216" height="64" rx="5" fill="#14315a" stroke="#60a5fa" strokeOpacity=".75" />
      <path d="M134 154V78l46-30 46 30v76Z" fill="url(#entrance-building)" stroke="#bfdbfe" strokeWidth="1.5" />
      <path d="m126 81 54-35 54 35" fill="none" stroke="#bfdbfe" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M180 46V19m0 1c12-7 21 7 34 0v19c-13 7-22-7-34 0" stroke="#dbeafe" strokeWidth="2" fill="none" strokeLinejoin="round" />
      <circle cx="180" cy="83" r="12" fill="#0b1e3c" stroke="#dbeafe" strokeWidth="2" />
      <path d="M180 76v8l5 3" fill="none" stroke="#dbeafe" strokeWidth="2" strokeLinecap="round" />
      <rect x="164" y="117" width="32" height="37" rx="3" fill="#0b1e3c" stroke="#a7f3d0" strokeWidth="2" />
      <path d="M180 119v34" stroke="#a7f3d0" strokeOpacity=".6" />
      {[89, 112, 237, 260].map((x) => <rect key={x} x={x} y="107" width="14" height="23" rx="2" fill="#a7f3d0" opacity=".85" />)}
      {[50, 310].map((x) => (
        <g key={x}><path d={`M${x} 151v-29`} stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" /><circle cx={x} cy="116" r="16" fill="#047857" /><circle cx={x-5} cy="111" r="10" fill="#34d399" /></g>
      ))}
      <path d="M155 161h50m-62 7h74" stroke="#93c5fd" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function KhposAccessPage() {
  return (
    <main className="flex min-h-screen w-full flex-col bg-slate-950 px-4 text-white sm:px-8 lg:px-12"
      style={{
        minHeight: "100dvh",
        paddingTop: "max(1rem, env(safe-area-inset-top, 0px))",
        paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
        paddingLeft: "max(clamp(1rem, 3vw, 3rem), env(safe-area-inset-left, 0px))",
        paddingRight: "max(clamp(1rem, 3vw, 3rem), env(safe-area-inset-right, 0px))",
        backgroundImage: "radial-gradient(ellipse at 85% 0%, rgba(14,116,144,.22), transparent 52%), radial-gradient(ellipse at 0% 100%, rgba(30,64,175,.19), transparent 45%)",
      }}>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 lg:gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Image src="/khpos-icon-192.png" alt="KHP-OS logo" width={64} height={64} priority className="size-12 shrink-0 rounded-xl sm:size-16" />
            <p className="text-xl font-black tracking-tight text-white sm:text-2xl">KHP-OS <span className="block text-xs font-medium tracking-normal text-slate-300 sm:text-sm">by KAEC-NG</span></p>
          </div>
          <span className="hidden text-xs font-semibold tracking-wide text-mint-300 sm:inline">School operations, simplified.</span>
        </header>

        <div className="flex flex-1 flex-col justify-center gap-4 sm:gap-5">
          <section aria-labelledby="welcome-heading" className="grid w-full min-w-0 items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)]">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-mint-300">Your school. One workspace.</p>
              <h1 id="welcome-heading" className="max-w-3xl text-[clamp(1.9rem,4.5vw,3.65rem)] font-black leading-[1.12] tracking-tight">
                Run your school with <span className="text-mint-300">KHP-OS</span>
              </h1>
              <div aria-hidden="true" className="mt-3 h-1 w-14 rounded-full bg-mint-300" />
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base lg:text-lg">
                Manage attendance, teaching, exams, finance and follow-up in one place.
              </p>
            </div>
            <div className="hidden justify-center md:flex"><SchoolIllustration /></div>
          </section>

          <section aria-label="Choose how to get started" className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
            <Link
              href="/account"
              aria-label="Sign in to your school — open your KHP-OS workspace"
              className="group flex min-h-40 min-w-0 flex-col items-start gap-3 rounded-2xl border-2 border-mint-100 bg-mint-200 p-4 shadow-xl transition-colors hover:bg-mint-100 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-6"
              style={{ backgroundColor: "#a7f3d0", color: "#102233" }}
            >
              <Building2 aria-hidden="true" className="size-10 shrink-0 rounded-xl bg-white p-2" />
              <span className="text-xl font-black leading-snug">Sign in to your school</span>
              <span className="text-sm font-semibold sm:text-base">Open your KHP-OS school workspace.</span>
              <span className="mt-auto flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-emerald-950 px-4 py-2.5 text-left text-sm font-bold text-white">
                Continue to sign in <ArrowRight aria-hidden="true" className="size-5 shrink-0 transition-transform motion-safe:group-hover:translate-x-1" />
              </span>
            </Link>
            <Link href="/assessment" className="group flex min-h-40 min-w-0 flex-col items-start gap-3 rounded-2xl border border-sky-300/40 bg-gradient-to-br from-sky-950 to-slate-900 p-4 shadow-lg transition-colors hover:border-sky-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-6">
              <BookOpenCheck aria-hidden="true" className="size-10 shrink-0 rounded-xl bg-sky-300/15 p-2 text-sky-200" />
              <span className="text-xl font-black leading-snug">Start the free School Health Check</span>
              <span className="text-sm text-sky-100 sm:text-base">Find out where your school can improve.</span>
              <span className="mt-auto flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-sky-300/40 bg-sky-900 px-4 py-2.5 text-left text-sm font-bold text-white">
                Start free health check <ArrowRight aria-hidden="true" className="size-5 shrink-0 transition-transform motion-safe:group-hover:translate-x-1" />
              </span>
            </Link>
          </section>

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
            <section className="min-w-0 rounded-2xl border border-white/15 bg-white/5 p-4 sm:p-5">
              <h2 className="text-base font-bold sm:text-lg">An example school day</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-300">
                {todayExamples.map(({ icon: Icon, title }) => (
                  <li key={title} className="flex items-center gap-2.5">
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-mint-300" />
                    {title}
                  </li>
                ))}
              </ul>
            </section>
            <section className="min-w-0 rounded-2xl border border-white/15 bg-white/5 p-4 sm:p-5">
              <h2 className="text-base font-bold sm:text-lg">Getting your school started</h2>
              <ol className="mt-3 space-y-2 text-sm text-slate-300">
                {startingSteps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-sky-300/15 text-xs font-bold text-sky-200">{index + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <p className="text-xs text-slate-400 sm:text-sm">Account access and KHP-OS access are intentionally different.</p>

          <div className="grid w-full grid-cols-1 items-start gap-3">
            <details className="group min-w-0 rounded-2xl border border-white/15 bg-white/5 px-4 text-sm text-white sm:px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-bold text-mint-300 [&::-webkit-details-marker]:hidden">
                Accept a School Custodian invitation <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-white/10 py-4"><CustodianSuccessionPanel scope="candidate" /></div>
            </details>
            <details className="group min-w-0 rounded-2xl border border-white/15 bg-white/5 px-4 text-sm text-slate-300 sm:px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-bold text-white [&::-webkit-details-marker]:hidden">
                KAEC HQ and platform administration <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-white/10 py-4">
                <p className="leading-6">For appointed KAEC team members and authorised platform administrators.</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  <Link href="/khpos/hq" className="inline-flex min-h-11 items-center text-mint-300 underline">Enter KAEC HQ</Link>
                  <Link href="/khpos/admin" className="inline-flex min-h-11 items-center text-mint-300 underline">Admin Console</Link>
                  <Link href="/khpos/admin/partnerships" className="inline-flex min-h-11 items-center text-mint-300 underline">Partnership Registry</Link>
                  <Link href="/khpos/portfolio" className="inline-flex min-h-11 items-center text-mint-300 underline">Portfolio Intelligence</Link>
                </div>
              </div>
            </details>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-white/10 pt-2 text-xs font-semibold text-slate-300 sm:justify-between sm:text-sm">
          <span className="text-slate-400">KHP-OS · KAEC-NG</span>
          <nav aria-label="Legal and support" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0">
            <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy</Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center underline underline-offset-4">Terms</Link>
            <Link href="/delete-account" className="inline-flex min-h-11 items-center underline underline-offset-4">Account deletion</Link>
            <Link href="/contact" className="inline-flex min-h-11 items-center underline underline-offset-4">Help</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
