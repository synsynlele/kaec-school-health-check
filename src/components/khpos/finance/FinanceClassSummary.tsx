"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";

import { useState } from "react";
import { currency } from "@/lib/khpos/ops/school-finance-shared";
import { card, LoadingState, Pager, secondary, str, useFinanceData, type FinanceCall, type Row } from "./FinanceControls";
import { excel, printFinance } from "./FinanceExports";

const figures = [
  ["Billed this term", "billed"], ["Discounts, scholarships & waivers", "waived"], ["Expected after adjustments", "expected"],
  ["Collected against this term", "collected"], ["Still owed this term", "outstanding"], ["Brought forward at term start", "broughtForward"],
  ["Old balances added during term", "openingAdded"], ["Collected against old fees this term", "priorCollected"],
  ["Old fees still owed", "priorRemaining"], ["Total still owed", "totalOwed"], ["Overdue of total", "overdue"],
] as const;
const className = (row: Row) => [row.class, row.arm].map(str).filter(Boolean).join(" · ");
type Report = { from: string; through: string; future?: boolean; rows: Row[] };

function Numbers({ row, compact = false }: { row: Row; compact?: boolean }) {
  return <dl className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:grid-cols-4">
    {figures.filter(([,key])=>!compact || ["expected","collected","priorRemaining","totalOwed"].includes(key)).map(([label, key]) => <div key={key} className={key === "totalOwed" ? "min-w-0 rounded-lg bg-emerald-950 p-3 text-white" : "min-w-0 rounded-lg bg-slate-50 p-3"}>
      <dt className="text-xs font-medium">{label}</dt><dd className="break-words font-bold tabular-nums">{currency(row[key])}</dd>
    </div>)}
  </dl>;
}

function ClassLearners({call,period,classKey,through,refresh,onLearner}: {
  call: FinanceCall; period: string; classKey: string; through: string; refresh: number; onLearner: (id: string) => void;
}) {
  const [offset,setOffset] = useState(0);
  const result = useFinanceData<Report>(call,"classes","learners",{period,classKey,through,offset},refresh);
  return <div className="space-y-3 border-t border-slate-200 pt-3">
    <h4 className="font-bold">Learner balances</h4>
    <LoadingState {...result} />
    {result.data?.rows.slice(0,50).map(row => <details key={str(row.id)} className="min-w-0 rounded-xl border border-slate-200 p-3">
      <summary className="min-h-11 cursor-pointer break-words py-2 font-semibold">
        {str(row.name) || "Learner"} · {Number(row.invoices) === 0 ? "Not billed this term · " : ""}{currency(row.totalOwed)} owed
      </summary>
      <div className="space-y-2">
        <p className="break-words text-sm">{str(row.admission)}</p><Numbers row={row} compact />
            <details className="rounded-lg border border-slate-200 px-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-bold">See full breakdown</summary><div className="pb-3"><Numbers row={row} /></div></details>
        {Boolean(row.canOpen) && <button type="button" className={secondary} onClick={() => onLearner(str(row.id))}>Open fee statement and receipts</button>}
      </div>
    </details>)}
    {result.data && <Pager offset={offset} setOffset={setOffset} more={result.data.rows.length > 50} />}
  </div>;
}

export function FinanceClassSummary({call,period,refresh,school,campus,term,onLearner}: {
  call: FinanceCall; period: string; refresh: number; school: string; campus: string; term: string; onLearner?: (id: string) => void;
}) {
  const [active,setActive] = useState("");
  const [error,setError] = useState("");
  const report = useFinanceData<Report>(call,"classes","summary",{period},refresh,Boolean(period));
  const data = report.data;
  const sorted = data && [...data.rows].sort((a,b)=>className(a).localeCompare(className(b),undefined,{numeric:true}));
  const totals = sorted ? Object.fromEntries(figures.map(([,key])=>[key,sorted.reduce((sum,row)=>sum+Number(row[key]),0)])) : {};
  function exportRows(pdf: boolean) {
    if (!data || !sorted) return;
    setError("");
    const metadata = { title:"Reporting scope", rows:[["School","Campus","Term","From","Through"],[school,campus,term,data.from,data.through]] };
    const counts = (key: string) => sorted.reduce((sum,row)=>sum+Number(row[key]),0);
    const section = { title:"Class payment summary (NGN)", rows:[
      ["Class","Learners","Not billed this term",...figures.map(([label])=>label)],
      ...sorted.map(row=>[className(row),Number(row.learners),Number(row.notBilled),...figures.map(([,key])=>Number(row[key])/100)]),
      ["Campus total",counts("learners"),counts("notBilled"),...figures.map(([,key])=>Number(totals[key])/100)],
    ] };
    if (pdf) {
      const pdfSections = [metadata,...(sorted.length ? [...sorted.map(row=>({title:className(row),row})),{title:"Campus total",row:totals}].map(({title,row})=>({
        title, rows:[["Measure","Amount"],...figures.map(([label,key])=>[label,currency(row[key])])],
      })) : [])];
      printFinance("Class payment summary",school,pdfSections);
    } else {
      void excel("class-payment-summary-"+data.through,[metadata,section]).catch(()=>setError("The Excel file could not be created. Try again."));
    }
  }
  return <section className={card} aria-label="Class payment summary">
    <div><h2 className="text-xl font-bold">Class payment summary</h2>
      <p className="text-sm text-slate-700">See what each class was billed, what was applied to those invoices, and what families still owe.</p>
    </div>
    <LoadingState {...report} />
    {data?.future && <p>This accounting period has not started.</p>}
    {data && !data.future && <>
      <p className="text-sm text-slate-700">{term} · {campus} · Figures through {data.through}. Earlier-term payments do not count toward this term’s collections. Collections include applied credit, net of refunds; unused credit is not counted.</p>
      <p className="text-sm text-slate-700">Class comes from this term’s invoice where available, otherwise from the campus roster or the latest invoice. Not billed means no invoice was found for this term; a learner may still owe older fees.</p>
      {sorted?.length ? <>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={()=>exportRows(false)}>Download Excel</button>
          <button type="button" className={secondary} onClick={()=>exportRows(true)}>Print or save PDF</button>
        </div>
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
        <h3 className="text-lg font-bold">Campus total</h3><Numbers row={totals} />
        <div className="space-y-3">
          {<RecordPagination items={sorted} label="Class balances" renderItem={row=><article key={str(row.classKey)} className="space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="font-bold">{className(row)}</h3>
                <p className="text-sm text-slate-700">{str(row.learners)} learners · {str(row.notBilled)} not billed this term</p>
              </div>
              {onLearner && <button type="button" className={secondary} aria-expanded={active===row.classKey}
                onClick={()=>setActive(active===row.classKey?"":str(row.classKey))}>{active===row.classKey?"Hide learners":"View learners"}</button>}
            </div>
            <Numbers row={row} compact />
            <details className="rounded-lg border border-slate-200 px-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-bold">See full breakdown</summary><div className="pb-3"><Numbers row={row} /></div></details>
            {onLearner && active===row.classKey && <ClassLearners key={active} call={call} refresh={refresh} period={period} classKey={active} through={data.through} onLearner={onLearner} />}
          </article>} />}
        </div>
      </> : <p>No learner fee records for this campus and period.</p>}
    </>}
  </section>;
}
