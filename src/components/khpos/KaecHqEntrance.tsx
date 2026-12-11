import Link from "next/link";
import { ArrowLeft, ArrowRight, ClipboardCheck, Network, ShieldCheck } from "lucide-react";

function HqNetworkMarkPaths() {
  return <>
    <rect x="1" y="1" width="54" height="54" rx="14" fill="#172554" stroke="#a5b4fc" strokeWidth="2" />
    <path d="M28 21v9m-13 6v-6h26v6" fill="none" stroke="#e0e7ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="22" y="10" width="12" height="12" rx="3" fill="#fbbf24" />
    <rect x="9" y="35" width="12" height="11" rx="3" fill="#a5b4fc" />
    <rect x="35" y="35" width="12" height="11" rx="3" fill="#a5b4fc" />
  </>;
}

export function KaecHqMark({ className = "size-12" }: { className?: string }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 56 56" className={className}>
    <HqNetworkMarkPaths />
  </svg>;
}

function ConnectedSchools() {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 360 245" className="mx-auto h-auto w-full max-w-[360px]">
    <circle cx="180" cy="120" r="108" fill="#312e81" opacity=".32" /><circle cx="180" cy="120" r="82" fill="none" stroke="#818cf8" strokeDasharray="2 8" opacity=".7" />
    <g fill="none" stroke="#a5b4fc" strokeWidth="2" strokeDasharray="5 6"><path d="M88 63l92 57 90-72M180 120l101 70m-101-70-98 68" /></g>
    <g fill="#1e1b4b" stroke="#a5b4fc" strokeWidth="2">
      <rect x="53" y="35" width="70" height="55" rx="12" /><rect x="237" y="23" width="69" height="54" rx="12" />
      <rect x="47" y="161" width="69" height="55" rx="12" /><rect x="246" y="164" width="69" height="55" rx="12" />
    </g>
    <g stroke="#e0e7ff" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {[[88,62],[271,50],[81,188],[280,191]].map(([x,y])=><path key={x} d={`M${x-16} ${y}l16-10 16 10m-28-1v13h24v-13m-14 13v-9h5v9`} />)}
    </g>
    <g transform="translate(143 83) scale(1.32)">
      <HqNetworkMarkPaths />
    </g>
    <circle cx="120" cy="82" r="4" fill="#fbbf24" /><circle cx="237" cy="75" r="4" fill="#fbbf24" /><circle cx="118" cy="166" r="4" fill="#fbbf24" /><circle cx="245" cy="165" r="4" fill="#fbbf24" />
  </svg>;
}

export function KaecHqEntrance({ dedicated = false }: { dedicated?: boolean }) {
  return <main className="min-h-screen bg-[#0b1025] px-4 py-6 text-white sm:px-8 lg:px-12" style={{ minHeight: "100dvh", backgroundImage: "radial-gradient(ellipse at 80% 15%, rgba(67,56,202,.32), transparent 62%)" }}>
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><KaecHqMark /><div><p className="text-xl font-black">KAEC HQ</p><p className="text-xs font-semibold text-indigo-200">KAEC-NG · Private workspace</p></div></div>
        <Link href="/khpos" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-indigo-100 underline underline-offset-4"><ArrowLeft size={16} aria-hidden="true" /> School Operations</Link>
      </header>
      <section className="grid min-w-0 items-center gap-4 rounded-[28px] border border-indigo-300/30 bg-indigo-950/50 p-5 sm:p-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:p-12">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-300">For KAEC-NG executives and Pathfinders</p>
          <h1 className="mt-3 text-[clamp(2rem,5vw,4rem)] font-black leading-[1.05] tracking-tight">Support schools.<br />Follow through.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-indigo-100">See the schools you support, the assignments you own, and the decisions that need your attention.</p>
          <Link prefetch={false} href="/account?next=%2Fkhpos%2Fhq" className="mt-5 inline-flex min-h-12 items-center gap-3 rounded-xl bg-amber-300 px-5 py-3 text-sm font-black text-slate-950 hover:bg-amber-200">{dedicated ? "Continue to KAEC HQ" : "Sign in to KAEC HQ"} <ArrowRight size={18} aria-hidden="true" /></Link>
          <p className="mt-3 text-sm leading-6 text-indigo-200">Use your existing KAEC account. An authorised HQ appointment is required.</p>
        </div>
        <ConnectedSchools />
      </section>
      <ul className="grid gap-3 sm:grid-cols-3" aria-label="Inside KAEC HQ">
        {[
          { Icon: Network, title: "Schools you support", body: "Find the schools you are assigned to." },
          { Icon: ClipboardCheck, title: "Assignments", body: "See what needs doing and record what changed." },
          { Icon: ShieldCheck, title: "Decisions and reviews", body: "Act on the decisions your role is authorised to handle." },
        ].map(({ Icon, title, body }) => <li key={title} className="rounded-2xl border border-indigo-300/25 bg-white/5 p-4"><Icon className="size-5 text-amber-300" aria-hidden="true" /><strong className="mt-3 block">{title}</strong><p className="mt-1 text-sm leading-6 text-indigo-200">{body}</p></li>)}
      </ul>
    </div>
  </main>;
}
