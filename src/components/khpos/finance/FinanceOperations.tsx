"use client";

import { createBrowserSupabaseClient } from "@/lib/supabase/client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { currency, financeCategories, financeDate, financeKinds, toKobo } from "@/lib/khpos/ops/school-finance-shared";
import { Expand, Field, FinanceForm, Grid, LoadingState, Pager, Search, card, money, options, secondary, str, useFinanceData,
  type FinanceCall, type Option, type Row, type Write } from "./FinanceControls";
import { allPages, download, excel, printFinance } from "./FinanceExports";
import { FinanceOpeningImport } from "./FinanceOpeningImport";
import { FinanceAttachment } from "./FinanceAttachment";
import { classChoices } from "./FinanceLearners";

export type OperationProps = {
  call: FinanceCall; write: Write; refresh: number; busy: boolean; period: string; closed: boolean;
  accounts: Row[]; school: string; schoolId: string; campusId: string; canApprove: boolean; start: string; end: string; reviewThreshold: string;
};
function defaultDate(start: string, end: string) {
  const today = financeDate();
  return today > end ? end : today < start ? "" : today;
}
function dateField(p: OperationProps) {
  return <Field label="Accounting date" name="date" type="date" value={defaultDate(p.start,p.end)} />;
}

function Lookup({ call, select, target, refresh }: {
  call: FinanceCall; select: (id: string, row?: Row) => void; target: string; refresh: number;
}) {
  const [query,setQuery] = useState("");
  const found = useFinanceData<Row[]>(call,"register","learners",{ search:query },refresh,Boolean(query));
  return <div className="space-y-2">
    <Search label="Find learner by name or admission number" onSearch={setQuery} />
    <LoadingState {...found} />
    {found.data && <label className="grid gap-1 text-sm font-bold">Learner
      <select className="min-h-11 rounded-xl border border-slate-300 bg-white p-2 text-base" value={target} onChange={event => {
        const id = event.target.value;
        select(id, found.data?.find(row => row.id===id));
      }}>
        <option value="">Choose…</option>
        {found.data.slice(0,50).map(row => <option key={str(row.id)} value={str(row.id)}>{str(row.name)} · {str(row.admission)}</option>)}
      </select>
    </label>}
  </div>;
}

const paymentPlans: Option[] = [["1","One payment"],["2","Up to 2 instalments"],["3","Up to 3 instalments"],["4","Up to 4 instalments"]];
const amountField = <Field label="Amount (₦)" name="amount" type="money" placeholder="0.00" />;
const referenceField = <Field label="Unique reference" name="reference" maxLength={160} placeholder="Receipt book or deposit reference" />;

export function PostingForm({ p, kind, invoice, learner, original }: { p: OperationProps; kind: string; invoice?: Row; learner?: string; original?: Row }) {
  const [paymentAmount,setPaymentAmount] = useState("");
  const [epoch,setEpoch] = useState(0);
  const [receipt,setReceipt] = useState("");
  const [printError,setPrintError] = useState("");
  const review = ["credit","openingDebt","discount","scholarship","waiver","refund","reverse"].includes(kind);
  const account = ["payment","income","expense","transfer"].includes(kind);
  const categories = kind === "income" || kind === "expense" ? financeCategories[kind].map((category): Option => [category,category]) : null;
  return <div className="space-y-3"><FinanceForm key={epoch} disabled={p.busy || p.closed || (account && !p.accounts.length) || (kind==="payment" && Boolean(invoice) && Number(invoice?.balance)<=0)}
    submitLabel={review ? "Send for approval" : kind==="payment" ? "Record payment" : kind==="apply" ? "Apply credit" : "Record transaction"}
    onSubmit={async data => {
      const result = await p.write("ledger","post",{ ...data,period:p.period,kind,invoice:invoice?.id,learner,
        original:original?.id,amount:kind==="reverse" ? str(original?.amount) : toKobo(data.amount) },
      review ? "Sent for School Custodian review." : kind==="apply" ? "Credit applied to the invoice." : "Transaction recorded.");
      if (result) {
        setEpoch(n=>n+1);
        if (kind==="payment") { setReceipt(str(result.id)); setPaymentAmount(""); }
      }
    }}>
    {kind==="reverse" ? <p className="text-sm font-bold">Reverse {currency(original?.amount)}</p> : kind==="payment" ?
      <div className="space-y-1">
        <label className="grid gap-1 text-sm font-semibold">Amount (₦)
          <input name="amount" inputMode="decimal" required value={paymentAmount} onChange={event=>setPaymentAmount(event.target.value)}
            placeholder="0.00" className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
        </label>
        {invoice && Number(invoice.balance)>0 && <button type="button" className="min-h-10 text-sm font-semibold text-brand-800 underline"
          onClick={()=>setPaymentAmount((Number(invoice.balance)/100).toFixed(2))}>Use outstanding amount ({currency(invoice.balance)})</button>}
      </div> : amountField}
    {account && <Field label={kind==="transfer" ? "From account" : "Cash or bank account"} name="account" choices={options(p.accounts)} value={p.accounts.length===1 ? str(p.accounts[0].id) : ""} />}
    {kind==="transfer" && <Field label="To account" name="destination" choices={options(p.accounts)} />}
    {dateField(p)}
    {!["openingDebt","payment","apply"].includes(kind) && referenceField}

    {categories && <Field label="Category" name="category" choices={categories} />}
    {kind==="expense" && <Field label="Department or responsibility area" name="department" required={false} />}
    <Field label={review ? "Reason for this request" : kind==="payment" ? "Notes (optional)" : "Description"} name="note" maxLength={1000} required={review} />
    {kind==="expense" && Number(p.reviewThreshold)>0 && <p className="text-sm text-slate-700">Expenses from {currency(p.reviewThreshold)} require review. Add a description of at least 10 characters.</p>}
  </FinanceForm>
  {receipt && <button className={secondary} onClick={()=>{
    setPrintError("");
    void p.call<Row[]>("ledger","receipt",{ period:p.period,id:receipt }).then(([row])=>{
      if (!row) throw new Error("The receipt is not available yet.");
      printReceipt(row,p.school);
    }).catch(error=>setPrintError(error.message));
  }}>Print or save this receipt as PDF</button>}
  {printError && <p className="text-sm text-rose-800" role="alert">{printError}</p>}
  </div>;
}

function printInvoice(row: Row, school: string) {
  printFinance(row.opening ? "Opening balance #" + str(row.number) : "Fee invoice #" + str(row.number),school,[{ title:str(row.learner_name),rows:[
    ["Admission number",str(row.admission_number)],["Charge",str(row.label)],["Issued",str(row.issued)],
    ["Due",str(row.due)],["Amount",money(row,"amount")],["Outstanding",money(row,"balance")],
  ] }]);
}

export function printReceipt(row: Row, school: string) {
  const refund = row.kind==="refund";
  printFinance((refund ? "Refund record #" : "Fee receipt #") + str(row.number),school,[{
    title:refund ? "Recorded fee refund" : "Recorded fee payment",
    rows:[["Learner",str(row.learner)],["Admission number",str(row.admission_number)],["Recorded date",str(row.posted)],["Reference",str(row.reference)],
      ["Account",str(row.account)],["Invoice",str(row.invoice) || "Unallocated"],
      ["Amount",money(row,"amount")],["Reconciliation",row.reconciled ? "Checked against statement or cash count" : "Awaiting reconciliation"]],
  }]);
}

export function LearnerStatement({ p, learner }: { p: OperationProps; learner: string }) {
  const [offset,setOffset] = useState(0);
  const [error,setError] = useState("");
  const [working,setWorking] = useState(false);
  const statement = useFinanceData<{ credit: number; invoices: Row[]; transactions: Row[] }>(
    p.call,"ledger","statement",{ period:p.period,learner,offset },p.refresh);
  async function downloadReceipt() {
    setWorking(true);setError("");
    try {
      const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
      if (!session) throw new Error("Sign in to download the receipt.");
      const response=await fetch("/api/khpos/ops/finance/"+p.schoolId,{
        method:"POST", cache:"no-store", headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({surface:"ledger",action:"feeSummaryReceipt",campus:p.campusId,input:{learner}}),
      });
      if(!response.ok) throw new Error("The receipt could not be downloaded.");
      download("learner-fee-summary.pdf",await response.blob());
    } catch(cause) {setError(cause instanceof Error ? cause.message : "The receipt could not be downloaded.");}
    finally {setWorking(false);}
  }

  async function exportStatement() {
    setWorking(true);setError("");
    try {
      const invoices: Row[] = [];
      const transactions: Row[] = [];
      let credit = 0;
      for (let offset = 0; offset <= 250000; offset += 50) {
        const page = await p.call<{ credit: number; invoices: Row[]; transactions: Row[] }>("ledger","statement",{ period:p.period,learner,offset });
        credit = page.credit;
        invoices.push(...page.invoices.slice(0,50));transactions.push(...page.transactions.slice(0,50));
        if (page.invoices.length<=50 && page.transactions.length<=50) break;
        if (offset===250000) throw new Error("This statement is too large to print at once.");
      }
      printFinance("Learner fee statement",p.school,[
        { title:str(invoices[0]?.learner_name) || "Learner account",rows:[["Through",p.end],["Available credit",currency(credit)]] },
        { title:"Invoices",rows:[["Number","Charge","Due","Billed","Outstanding"],...invoices.map(row => [
          str(row.number),str(row.label),str(row.due),money(row,"amount"),money(row,"balance"),
        ])] },
        { title:"Transactions",rows:[["Date","Type","Reference","Amount"],...transactions.map(row => [
          str(row.posted),financeKinds[str(row.kind)] ?? "",str(row.reference),money(row,"amount"),
        ])] },
      ]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Statement could not be prepared."); }
    finally { setWorking(false); }
  }
  return <div className="space-y-3">
    <LoadingState {...statement} />
    {statement.data && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Available credit {currency(statement.data.credit)}</p>
        <button className={secondary} disabled={working} onClick={() => void downloadReceipt()}>Download fee summary receipt</button>
        <button className={secondary} disabled={working} onClick={() => void exportStatement()}>Print or save fee statement as PDF</button>
      </div>
      <Grid rows={statement.data.invoices.slice(0,50)} columns={[
        ["Invoice",r=>str(r.number)],["Charge",r=>str(r.label)],["Due",r=>str(r.due)],["Billed",r=>money(r,"amount")],["Outstanding",r=>money(r,"balance")],
      ]} empty="No invoices for this learner through the selected period." />
      <Grid rows={statement.data.transactions.slice(0,50)} columns={[
        ["Date",r=>str(r.posted)],["Type",r=>financeKinds[str(r.kind)]],["Reference",r=>str(r.reference)],["Amount",r=>money(r,"amount")],
      ]} empty="No transactions for this learner through the selected period." />
      <Pager offset={offset} setOffset={setOffset} more={statement.data.invoices.length>50 || statement.data.transactions.length>50} />
    </>}
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
  </div>;
}

function collectionLink(p: OperationProps, learner: string, invoice = "") {
  return `/khpos/${p.schoolId}/financial-health/fee-collection?` +
    new URLSearchParams({ campus:p.campusId, period:p.period, learner, invoice });
}

function ScheduledBulkInvoices({ p, classes, locked }: { p: OperationProps; classes: Row[]; locked: boolean }) {
  const [classId,setClassId] = useState("");
  const [offset,setOffset] = useState(0);
  const [checked,setChecked] = useState<Record<string,string>>({});
  const [sharedOption,setSharedOption] = useState("");
  const [error,setError] = useState("");
  const [options,setOptions] = useState<Row[]>([]);
  const [loading,setLoading] = useState(false);
  const selectedClass=classes.find(row=>row.id===classId);
  const learners=useFinanceData<Row[]>(p.call,"register","learners",{
    view:"current",class:selectedClass?.name,arm:str(selectedClass?.arm),period:p.period,offset,
  },p.refresh,Boolean(selectedClass));
  const selected=Object.entries(checked);
  const missing=selected.some(([,schedule])=>!schedule);
  const visible=learners.data?.slice(0,50) ?? [];
  const remainingOnPage=visible.filter(row=>!Object.hasOwn(checked,str(row.id))).length;
  const allOnPage=visible.length>0 && remainingOnPage===0;
  const optionsList=options.map(option=><option value={str(option.id)} key={str(option.id)}>
    {[str(option.display_label || option.label),str(option.fee_category),money(option,"amount")].filter(Boolean).join(" · ")}
  </option>);

  function selectClass(id:string) {
    setClassId(id);setChecked({});setSharedOption("");setOptions([]);setOffset(0);setError("");setLoading(Boolean(id));
  }

  const { call, period, refresh } = p;
  useEffect(()=>{
    if(!classId) return;
    let current=true;
    void allPages(offset=>call<Row[]>("ledger","schedules",{period,offset})).then(schedules=>{
      if(!current) return;
      const options=schedules.filter(row=>row.class_id===classId);
      setOptions(options);
      setError("");
      const valid=new Set(options.map(row=>str(row.id)));
      setSharedOption(previous=>valid.has(previous) ? previous : "");
      setChecked(previous=>Object.fromEntries(Object.entries(previous).map(([learner,schedule])=>[
        learner,valid.has(schedule) ? schedule : "",
      ])));
    }).catch(cause=>{
      if(current) setError(cause instanceof Error ? cause.message : "Could not load saved invoice options.");
    }).finally(()=>{
      if(current) setLoading(false);
    });
    return ()=>{current=false;};
  },[call,classId,period,refresh]);

  return <Expand title="Choose invoice options by learner">
    <div className="space-y-4">
      <label className="grid gap-1 text-sm font-semibold">Class and arm
        <select className={secondary} value={classId} disabled={locked || loading} onChange={event=>selectClass(event.target.value)}>
          <option value="">Choose a class</option>
          {classChoices(classes).map(([id,name])=><option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <LoadingState loading={loading} error={error} />
      <LoadingState {...learners} />
      {selectedClass && !loading && !error && !options.length && <p className="text-sm">Save a fee schedule for this class to add an invoice option.</p>}
      {learners.data && options.length>0 && <>
        {visible.length>0 && <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={allOnPage} disabled={locked || (!allOnPage && selected.length+remainingOnPage>50)}
              onChange={event=>{
                const include=event.target.checked;
                setChecked(current=>{
                  const next={...current};
                  for(const row of visible) {
                    const id=str(row.id);
                    if(!include) delete next[id];
                    else if(!Object.hasOwn(next,id)) next[id]="";
                  }
                  return next;
                });
              }} />
            Select all on this page
          </label>
          {selected.length>0 && <>
            <label className="grid gap-1 text-sm font-semibold">Invoice option for selected learners
              <select className={secondary} value={sharedOption} disabled={locked}
                onChange={event=>setSharedOption(event.target.value)}>
                <option value="">Choose an invoice</option>
                {optionsList}
              </select>
            </label>
            <button type="button" className={secondary} disabled={locked || !sharedOption}
              onClick={()=>setChecked(current=>Object.fromEntries(Object.keys(current).map(id=>[id,sharedOption])))}>
              Apply to {selected.length} selected
            </button>
            <button type="button" className={secondary} disabled={locked} onClick={()=>setChecked({})}>Clear selection</button>
          </>}
        </div>}
        {!allOnPage && selected.length+remainingOnPage>50 && <p className="text-sm">You can select up to 50 learners per batch.</p>}
        <Grid rows={visible} columns={[
          ["Learner",row=> <label className="flex items-center gap-2">
            <input type="checkbox" checked={Object.hasOwn(checked,str(row.id))}
              disabled={locked || (selected.length>=50 && !Object.hasOwn(checked,str(row.id)))}
              onChange={event=>{
                const id=str(row.id), include=event.target.checked;
                setChecked(current=>{
                  const next={...current};
                  if(include) next[id]=""; else delete next[id];
                  return next;
                });
              }} />
            {[row.name,row.admission].map(str).filter(Boolean).join(" · ")}
          </label>],
          ["Invoice option",row=><select className={secondary} aria-label={"Invoice option for "+str(row.name)}
            value={checked[str(row.id)] ?? ""} disabled={locked || !Object.hasOwn(checked,str(row.id))}
            onChange={event=>{const option=event.target.value;setChecked(current=>({...current,[str(row.id)]:option}));}}>
            <option value="">Choose an invoice</option>
            {optionsList}
          </select>],
        ]} />
        <Pager offset={offset} setOffset={setOffset} more={learners.data.length>50} />
      </>}
      {selected.length>0 && <FinanceForm disabled={locked || missing || loading || Boolean(error)} submitLabel={"Issue "+selected.length+" invoices"} onSubmit={async data=>{
        const result=await p.write("ledger","billLearnerBatch",{...data,period:p.period,
          rows:selected.map(([learner,schedule])=>({learner,schedule}))},"Invoices issued.");
        if(result) setChecked({});
      }}>
        {dateField(p)}
        {missing && <p className="text-sm">Choose an invoice option for every selected learner.</p>}
      </FinanceForm>}
    </div>
  </Expand>;
}

function ClassInvoiceGroups({ rows, columns, empty }: {
  rows: Row[]; columns: Parameters<typeof Grid>[0]["columns"]; empty?: string;
}) {
  const groups=new Map<string,Row[]>();
  for (const row of rows) {
    const name=[row.class_label,row.arm].map(str).filter(Boolean).join(" · ") || "Class unassigned";
    const group=groups.get(name);
    if (group) group.push(row);
    else groups.set(name,[row]);
  }
  if (!groups.size) return <Grid rows={[]} columns={columns} empty={empty} />;
  return <div className="space-y-2">
    {[...groups].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([name,records])=>
      <Expand key={name} title={name+" ("+records.length+")"}>
        <Grid rows={records} columns={columns} />
      </Expand>
    )}
  </div>;
}

function ReceiptBranding({p}: {p:OperationProps}) {
  const [logo,setLogo]=useState<File>();
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);

  async function save() {
    if(!logo) return;
    setError("");
    if(!["image/png","image/jpeg"].includes(logo.type) || logo.size>80*1024) {
      setError("Choose a PNG or JPEG school logo under 80 KB.");
      return;
    }
    setSaving(true);
    try {
      const data=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error("Could not read the logo."));
        reader.onload=()=>resolve(String(reader.result));
        reader.readAsDataURL(logo);
      });
      await p.write("ledger","saveReceiptLogo",{logo:data},"School receipt logo saved.");
    } catch(cause){setError(cause instanceof Error ? cause.message : "Could not save the logo.");}
    finally {setSaving(false);}
  }

  return <Expand title="Receipt branding">
    <div className="space-y-3">
      <p className="text-sm">The school name is taken from KHP-OS. Upload a school logo for staff and parent receipts.</p>
      <label className="grid gap-1 text-sm font-semibold">School logo (PNG or JPEG up to 80 KB)
        <input type="file" accept="image/png,image/jpeg" disabled={saving || p.busy}
          onChange={event=>setLogo(event.target.files?.[0])} />
      </label>
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      <button type="button" className={secondary} disabled={!logo || saving || p.busy}
        onClick={()=>void save()}>{saving?"Saving…":"Save school logo"}</button>
    </div>
  </Expand>;
}

export function FinanceBilling({ p, classes, initialLearner, reload }: {
  p: OperationProps; classes: Row[]; initialLearner: string; reload: () => void;
}) {
  const [learner,setLearner] = useState(initialLearner);
  const [invoice,setInvoice] = useState<Row>();
  const [correction,setCorrection] = useState<"editInvoice" | "deleteInvoice">();
  const [adjustment,setAdjustment] = useState("discount");
  const actionPanel=useRef<HTMLDivElement>(null);
  const [editOptions,setEditOptions]=useState<Row[]>();
  const [optionsError,setOptionsError]=useState("");
  const invoiceId=invoice?.id;
  const invoiceClass=invoice?.class_label;
  const invoiceArm=str(invoice?.arm);
  const {call,period}=p;
  useEffect(()=>{
    if(correction!=="editInvoice" || !invoiceId) return;
    let current=true;
    void allPages(offset=>call<Row[]>("ledger","schedules",{period,offset})).then(rows=>{
      if(current) setEditOptions(rows.filter(row=>row.class_label===invoiceClass && str(row.arm)===invoiceArm));
    }).catch(cause=>{
      if(current) setOptionsError(cause instanceof Error ? cause.message : "Could not load invoice options.");
    });
    return ()=>{current=false;};
  },[call,period,correction,invoiceId,invoiceClass,invoiceArm]);
  useEffect(()=>{
    if(!invoiceId) return;
    actionPanel.current?.scrollIntoView({block:"start"});
    actionPanel.current?.focus({preventScroll:true});
  },[invoiceId,correction]);
  const [search,setSearch] = useState("");
  const [offset,setOffset] = useState(0);
  const [scheduleOffset,setScheduleOffset] = useState(0);
  const [editingSchedule,setEditingSchedule] = useState<Row>();
  const scheduleEditor=useRef<HTMLDivElement>(null);
  const editing=editingSchedule?.period_id===p.period ? editingSchedule : undefined;
  const editingId=editing?.id;
  useEffect(()=>{
    if(!editingId) return;
    scheduleEditor.current?.scrollIntoView({block:"start"});
    scheduleEditor.current?.focus({preventScroll:true});
  },[editingId]);
  const result = useFinanceData<Row[]>(p.call,"ledger","invoices",{ period:p.period,search,offset,groupByClass:true },p.refresh);
  const schedules = useFinanceData<Row[]>(p.call,"ledger","schedules",{ period:p.period,offset:scheduleOffset },p.refresh);
  const locked = p.busy || p.closed;

  return <section className={card}>
    <h2 className="text-xl font-bold">Fees and invoices</h2>
    {p.canApprove && <ReceiptBranding key={p.schoolId} p={p} />}
    {p.closed && <p className="text-sm text-slate-700">This period is closed. View or export its records below.</p>}
    <Expand title="Saved class invoice options">
      <div className="space-y-4">
        <div ref={scheduleEditor} tabIndex={-1} className="scroll-mt-24 space-y-2">
          <FinanceForm key={str(editing?.id || p.period)}
            title={editing ? "Edit "+str(editing.display_label || editing.label) : "Create a class invoice option"}
            disabled={locked || !classes.length}
            submitLabel={editing ? "Save changes" : "Save invoice option"} onSubmit={async row => {
              const identity=editing ? {
                class:editing.class_id,label:editing.label,feeCategory:editing.fee_category,displayLabel:row.label,editingSchedule:editing.id,
              } : row;
              const result=await p.write("ledger","saveSchedule",{ ...row,...identity,period:p.period,
                amount:toKobo(row.amount),annual:editing ? editing.annual===true : row.annual==="true",
                paymentLimit:Number(row.paymentLimit) },editing ? "Invoice option updated." : "Invoice option saved.");
              if(result && editing) setEditingSchedule(undefined);
            }}>
            {editing ? <p className="text-sm text-slate-700">
              {[editing.class_label,editing.arm,editing.fee_category].map(str).filter(Boolean).join(" · ")}
            </p> : <>
              <Field label="Class and arm" name="class" choices={classChoices(classes)} />
            </>}
            <Field label="Invoice name" name="label" placeholder="Tuition" maxLength={140}
              value={editing ? str(editing.display_label || editing.label) : undefined} />
            <Field label="Amount (₦)" name="amount" type="money" placeholder="0.00"
              value={editing ? (Number(editing.amount)/100).toFixed(2) : undefined} />
            <Field label="Due date" name="due" type="date" value={editing ? str(editing.due) : p.end} />
            {!editing && <>
              <Field label="Fee category" name="feeCategory" required={false} placeholder="Use the learner’s fee category" />
              <label className="flex items-center gap-2 text-sm"><input name="annual" type="checkbox" value="true" /> Bill once per academic session</label>
            </>}
            <Field label="Maximum payments on one invoice" name="paymentLimit" choices={paymentPlans}
              value={Array.isArray(editing?.instalments) ? String(Math.max(1,Math.min(4,editing.instalments.length))) : "1"} />
          </FinanceForm>
          {editing && <button type="button" className={secondary} onClick={()=>setEditingSchedule(undefined)}>Cancel edit</button>}
        </div>
        <LoadingState {...schedules} />
        {schedules.data && <><ClassInvoiceGroups rows={schedules.data.slice(0,50)} columns={[
          ["Invoice name",row=>str(row.display_label || row.label)],
          ["Category",row=>str(row.fee_category) || "All learners"],["Version",row=>str(row.version)],["Amount",row=>money(row,"amount")],
          ["Actions",row=><div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={locked} onClick={()=>setEditingSchedule(row)}>Edit</button>
            <button type="button" className={secondary} disabled={locked} onClick={async ()=>{
              if (!window.confirm("Delete this saved invoice option from the class dropdown? Issued invoices will keep their original terms.")) return;
              const result=await p.write("ledger","deleteSchedule",{period:p.period,schedule:row.id},"Invoice option deleted.");
              if(result) {
                if(editing?.id===row.id) setEditingSchedule(undefined);
                setScheduleOffset(0);
              }
            }}>Delete</button>
          </div>],
        ]} /><Pager offset={scheduleOffset} setOffset={setScheduleOffset} more={schedules.data.length>50} /></>}
      </div>
    </Expand>
    <ScheduledBulkInvoices key={p.period} p={p} classes={classes} locked={locked} />
    <details open={Boolean(initialLearner) || undefined} className="rounded-xl border border-slate-200 bg-slate-50">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-bold">Fee statements and opening balances</summary>
      <div className="border-t border-slate-200 p-4">
      <div className="space-y-3">
        <Lookup call={p.call} target={learner} select={setLearner} refresh={p.refresh} />
        {learner && <>
          <LearnerStatement key={learner} p={p} learner={learner} />
          <Link className={secondary} href={collectionLink(p,learner)}>Open fee collection</Link>
          <Expand title="Request a historical opening fee balance"><PostingForm key={learner} p={p} kind="openingDebt" learner={learner} /></Expand>
          <Expand title="Request a historical opening credit"><PostingForm key={learner} p={p} kind="credit" learner={learner} /></Expand>
        </>}
      </div>
      </div>
    </details>
    <Expand title="Import historical opening balances"><FinanceOpeningImport p={p} reload={reload} /></Expand>
    <Search label="Search invoices by name, admission number or charge" onSearch={query => {setSearch(query);setOffset(0);}} />
    {invoice && <div ref={actionPanel} tabIndex={-1} className="scroll-mt-24 space-y-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">Invoice #{str(invoice.number)} · {str(invoice.learner_name)}</h3>
        <button className={secondary} onClick={() => setInvoice(undefined)}>Close</button>
      </div>
      {correction ? <FinanceForm key={str(invoice.id)+correction} disabled={locked || (correction==="editInvoice" && !editOptions?.length)}
        title={correction==="editInvoice" ? "Edit fee invoice" : "Delete fee invoice"}
        submitLabel={correction==="editInvoice" ? "Save invoice changes" : "Confirm invoice deletion"}
        onSubmit={async row=>{
          const result=await p.write("ledger",correction,{...row,period:p.period,invoice:invoice.id},
            correction==="editInvoice" ? "Invoice updated." : "Invoice deleted.");
          if(result){setInvoice(undefined);setCorrection(undefined);setOffset(0);}
        }}>
        {correction==="editInvoice" && <>
          <LoadingState loading={!editOptions && !optionsError} error={optionsError} />
          {editOptions?.length===0 && <p className="text-sm">There are no saved invoice options for this class and term.</p>}
          {!!editOptions?.length && <Field label="Saved invoice option" name="schedule" choices={editOptions.map(option=>[
            str(option.id),[str(option.display_label || option.label),str(option.fee_category),money(option,"amount")].filter(Boolean).join(" · "),
          ])} />}
        </>}
        <Field label="Reason for correction" name="note" maxLength={1000} />
      </FinanceForm> : <Expand title="Apply credit or financial assistance">
        <div className="space-y-3">
          <label className="grid max-w-xs gap-1 text-sm font-semibold">Adjustment type
            <select className={secondary} value={adjustment} onChange={event => setAdjustment(event.target.value)}>
              {["discount","scholarship","waiver","apply"].map(kind => <option key={kind} value={kind}>{financeKinds[kind]}</option>)}
            </select>
          </label>
          <PostingForm key={str(invoice.id)+adjustment} p={p} kind={adjustment} invoice={invoice} />
        </div>
      </Expand>}
    </div>}
    <h3 className="text-lg font-semibold">Issued learner invoices</h3>
    <LoadingState {...result} />
    {result.data && <><ClassInvoiceGroups rows={result.data.slice(0,50)} columns={[
      ["Invoice",row=><strong>#{str(row.number)}</strong>],["Learner",row=>str(row.learner_name)],["Charge",row=>str(row.label)],
      ["Due",row=>str(row.due)],["Billed",row=>money(row,"amount")],["Outstanding",row=>money(row,"balance")],
      ["Actions",row=><div className="flex flex-wrap gap-2">
        <Link className={secondary} href={collectionLink(p,str(row.learner_id),str(row.id))}>Collect payment</Link>
        <button className={secondary} disabled={locked} onClick={() => {setCorrection(undefined);setInvoice(row);}}>Adjust balance</button>
        {row.editable!==true && <span className="self-center text-sm text-slate-600">Requires a finance adjustment</span>}
        {row.editable===true && !locked && <>
          <button className={secondary} onClick={()=>{setEditOptions(undefined);setOptionsError("");setCorrection("editInvoice");setInvoice(row);}}>Edit invoice</button>
          <button className={secondary} onClick={()=>{setCorrection("deleteInvoice");setInvoice(row);}}>Delete invoice</button>
        </>}
        <button className={secondary} onClick={() => printInvoice(row,p.school)}>Print invoice</button>
      </div>],
    ]} empty="No invoices yet. Set up a class fee or issue an individual invoice." />
      <Pager offset={offset} setOffset={setOffset} more={result.data.length>50} />
    </>}
  </section>;
}

function Approvals({ p }: { p: OperationProps }) {
  const [offset,setOffset] = useState(0);
  const [selected,setSelected] = useState<Row>();
  const result = useFinanceData<Row[]>(p.call,"ledger","requests",{ period:p.period,offset },p.refresh);
  return <div className="space-y-3">
    <LoadingState {...result} />
    {result.data && <><Grid rows={result.data.slice(0,50)} columns={[
      ["Request",row=>financeKinds[str(row.kind)]],["Amount",row=>currency((row.payload as Row).amount)],
      ["Reason",row=>str((row.payload as Row).note)],["Reference",row=>str((row.payload as Row).reference)],["Status",row=>str(row.status)],
      ["Review",row=>p.canApprove && row.status==="pending" && <button className={secondary} onClick={() => setSelected(row)}>Review</button>],
    ]} empty="There are no adjustment requests in this period." />
      <Pager offset={offset} setOffset={setOffset} more={result.data.length>50} />
    </>}
    {selected && <FinanceForm key={str(selected.id)} title={financeKinds[str(selected.kind)]+" · "+currency((selected.payload as Row).amount)}
      disabled={p.busy} submitLabel="Submit review" onSubmit={async row => {
        const result = await p.write("ledger",row.decision,{ period:p.period,id:selected.id,note:row.note },"Request reviewed.");
        if (result) setSelected(undefined);
      }}>
      <Field label="Decision" name="decision" choices={[["approveRequest","Approve and post"],["returnRequest","Return request"]]} />
      <Field label="Review note" name="note" maxLength={1000} />
    </FinanceForm>}
  </div>;
}

export function FinanceTransactions({ p, initialKind = "" }: { p: OperationProps; initialKind?: string }) {
  const [kind,setKind] = useState(initialKind || "expense");
  const [search,setSearch] = useState("");
  const [offset,setOffset] = useState(0);
  const [original,setOriginal] = useState<Row>();
  const [correctionKind,setCorrectionKind] = useState<"refund" | "reverse">("reverse");
  const [includeHistory,setIncludeHistory] = useState(false);
  const [exportError,setExportError] = useState("");
  const entries = useFinanceData<Row[]>(p.call,"ledger","entries",{ period:p.period,search,offset,includeHistory },p.refresh);
  return <section className={card}>
    <h2 className="text-xl font-bold">Income and expenses</h2>
    <Expand title="Record income, an expense or a transfer" open={initialKind ? true : undefined}>
      <div className="space-y-3">
        <label className="grid max-w-xs gap-1 text-sm font-semibold">Transaction type
          <select className={secondary} value={kind} onChange={event => setKind(event.target.value)}>
            {["expense","income","transfer"].map(type=><option key={type} value={type}>{financeKinds[type]}</option>)}
          </select>
        </label>
        <PostingForm key={kind} p={p} kind={kind} />
      </div>
    </Expand>
    <div id="approvals" className="scroll-mt-24"><Expand title="Adjustment approvals"><Approvals p={p} /></Expand></div>
    {original && <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-2"><h3 className="font-bold">Correct {str(original.reference)}</h3>
        <button className={secondary} onClick={() => setOriginal(undefined)}>Cancel</button></div>
      <PostingForm key={str(original.id)+correctionKind} p={p} kind={correctionKind} original={original} />
    </div>}
    <div className="flex flex-wrap items-end justify-between gap-2">
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={includeHistory}
        onChange={event=>{setIncludeHistory(event.target.checked);setOffset(0);}} /> Include earlier periods</label>
      <Search label="Search transaction history" onSearch={term=>{setSearch(term);setOffset(0);}} />
      <button className={secondary} onClick={() => {
        setExportError("");
        void allPages(offset => p.call<Row[]>("ledger","entries",{period:p.period,search,offset,includeHistory})).then(rows => excel("transaction-history",[
          { title:"Transactions",rows:[["Date","Reference","Type","Category","Account","Amount (kobo)","Status"],...rows.map(r=>[
            str(r.posted),str(r.reference),financeKinds[str(r.kind)] ?? "",str(r.category),str(r.account),str(r.amount),
            r.account ? (r.reconciled ? "Reconciled" : "Recorded") : "Non-cash",
          ])] },
        ])).catch(error => setExportError(error.message));
      }}>Export transactions</button>
    </div>
    {exportError && <p role="alert" className="text-sm text-rose-800">{exportError}</p>}
    <LoadingState {...entries} />
    {entries.data && <><Grid rows={entries.data.slice(0,50)} columns={[
      ["Date",r=>str(r.posted)],["Reference",r=>str(r.reference)],["Type",r=>financeKinds[str(r.kind)]],
      ["Account",r=>[r.account,r.destination].map(str).filter(Boolean).join(" → ")],
      ["Amount",r=>money(r,"amount")],["Status",r=>r.account ? (r.reconciled ? "Reconciled" : "Recorded") : "Non-cash"],
      ["Evidence",r=><FinanceAttachment school={p.schoolId} campus={p.campusId} entry={str(r.id)} />],
      ["Actions",r=><div className="flex gap-2">
        {["payment","refund"].includes(str(r.kind)) && <button className={secondary} onClick={() => printReceipt(r,p.school)}>Print receipt</button>}
        {r.kind==="payment" && <button className={secondary} disabled={p.closed || p.busy}
          onClick={()=>{setCorrectionKind("refund");setOriginal(r);}}>Request refund</button>}
        {["payment","credit","income","expense","transfer","discount","scholarship","waiver","apply"].includes(str(r.kind)) &&
          <button className={secondary} disabled={p.closed || p.busy} onClick={()=>{
            setCorrectionKind("reverse");setOriginal(r);
          }}>{r.kind==="credit" ? "Request credit removal" : r.kind==="payment" ? "Reverse incorrect payment" : "Request reversal"}</button>}
      </div>],
    ]} /><Pager offset={offset} setOffset={setOffset} more={entries.data.length>50} /></>}
  </section>;
}

export function FinanceAccounts({ p }: { p: OperationProps }) {
  const [offset,setOffset] = useState(0);
  const reconciliation = useFinanceData<Row[]>(p.call,"ledger","reconciliations",{ period:p.period,offset },p.refresh,Boolean(p.period));
  return <section className={card}>
    <h2 className="text-xl font-bold">Cash and bank accounts</h2>
    <Grid paginate rows={p.accounts} columns={[
      ["Account",r=>str(r.name)],["Type",r=>str(r.kind)],["Balance as of today",r=>money(r,"balance")],
      ["Reconciled through",r=>str(r.reconciled) || "Awaiting reconciliation"],
    ]} empty="Add a cash or bank account to start recording money received or paid." />
    <Expand title="Add a cash or bank account">
      <FinanceForm disabled={p.busy} submitLabel="Add account" onSubmit={async row => {
        await p.write("ledger","addAccount",{ ...row,opening:toKobo(row.opening || "0",true) });
      }}>
        <Field label="Account name" name="name" placeholder="Office cash" />
        <Field label="Account type" name="kind" choices={[["cash","Cash"],["bank","Bank"]]} />
        <Field label="Opening date" name="date" type="date" value={p.start || financeDate()} />
        <Field label="Opening balance (₦)" name="opening" type="money" required={false} placeholder="0.00" />
      </FinanceForm>
    </Expand>
    {p.period && <>
      <Expand title="Reconcile a statement or cash count">
        <FinanceForm disabled={p.busy || p.closed || !p.accounts.length} submitLabel="Save reconciliation" onSubmit={async row => {
          await p.write("ledger","reconcile",{ ...row,period:p.period,balance:toKobo(row.balance,true),confirmed:row.confirmed==="true" },"Reconciliation saved.");
        }}>
          <Field label="Account" name="account" choices={options(p.accounts)} />{dateField(p)}
          <Field label="Statement or cash count balance (₦)" name="balance" type="money" />{referenceField}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" required name="confirmed" value="true" />
            I matched every entry through this date to the statement or cash count.
          </label>
        </FinanceForm>
      </Expand>
      <LoadingState {...reconciliation} />
      {reconciliation.data && <><Grid rows={reconciliation.data.slice(0,50)} columns={[
        ["Account",r=>str(r.account)],["Through",r=>str(r.through_date)],["Balance",r=>money(r,"statement_balance")],["Reference",r=>str(r.reference)],
      ]} empty="No reconciliations recorded for this period." />
        <Pager offset={offset} setOffset={setOffset} more={reconciliation.data.length>50} />
      </>}
    </>}
  </section>;
}

export { Approvals };
