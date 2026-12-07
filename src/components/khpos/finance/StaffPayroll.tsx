"use client";
import {useState} from "react";
import {currency,financeDate,toKobo} from "@/lib/khpos/ops/school-finance-shared";
import {Field,FinanceForm,LoadingState,card,secondary,str,options,useFinanceData} from "./FinanceControls";
import type {OperationProps} from "./FinanceOperations";

type Payment={id:string;amount:number;date:string;reference:string;status:string};
type Salary={id:string|null;staff_id:string;name:string;salary:number|null;other_pay:number|null;other_description:string|null;paid:number;pending:number;payments:Payment[]};
function kobo(value:string){if(/^0(?:\.0{1,2})?$/.test(value.trim())||!value.trim())return "0";return toKobo(value);}
const naira=(v:number|null)=>((v??0)/100).toFixed(2);
function PayRow({p,row,month}:{p:OperationProps;row:Salary;month:string}){
 const total=(row.salary??0)+(row.other_pay??0), outstanding=Math.max(0,total-row.paid), available=Math.max(0,outstanding-row.pending);
 const [editing,setEditing]=useState(false);
 const date=financeDate();
 return <article className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold break-words">{row.name}</h3><p className="text-xs text-slate-600">{!row.id?"Not configured":row.pending>0?"Payment pending review":outstanding===0?"Paid":row.paid>0?"Part paid":"Unpaid"}</p></div>
    <button type="button" disabled={p.busy||row.paid>0||row.pending>0} className={secondary} onClick={()=>setEditing(v=>!v)}>{row.id?"Edit monthly amounts":"Set salary"}</button></div>
  {row.id&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
    {([["Salary",row.salary??0],["Other payments",row.other_pay??0],["Total due",total],["Paid",row.paid],["Pending",row.pending],["Outstanding",outstanding]] as [string,number][]).map(([label,value])=><div className="min-w-0 rounded-lg bg-slate-50 p-2" key={label}><p className="text-xs text-slate-600">{label}</p><p className="break-words font-bold tabular-nums">{currency(value)}</p></div>)}
  </div>}
  {row.other_description&&<p className="text-sm text-slate-700">{row.other_description}</p>}
  {editing&&<FinanceForm disabled={p.busy||row.paid>0||row.pending>0} submitLabel="Save monthly amounts" onSubmit={async data=>{
    await p.write("payroll","save",{month:month+"-01",staff:row.staff_id,salary:kobo(data.salary),otherPay:kobo(data.otherPay),otherDescription:data.otherDescription},"Monthly remuneration saved.");setEditing(false);
  }}>
   <Field name="salary" label="Monthly salary (₦)" type="money" value={naira(row.salary)}/>
   <Field name="otherPay" label="Other payments (₦)" type="money" value={naira(row.other_pay)} required={false}/>
   <Field name="otherDescription" label="Description of other payment" value={row.other_description??""} required={false}/>
  </FinanceForm>}
  {row.id&&available>0&&<details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold text-sm">Record actual payment</summary>
   {!p.period||p.closed?<p className="mt-2 text-sm">Select an open accounting period for the actual payment date.</p>:<div className="mt-3"><FinanceForm disabled={p.busy||!p.accounts.length||p.closed} submitLabel="Record payment in expenditure" onSubmit={async data=>{
     await p.write("payroll","pay",{month:month+"-01",payroll:row.id,period:p.period,account:data.account,date:data.date,amount:toKobo(data.amount),reference:data.reference,confirmed:data.confirmed},"Payment recorded in expenditure.");
   }}>
    <Field name="amount" label="Amount actually paid (₦)" type="money" value={naira(available)}/>
    <Field name="account" label="Cash or bank account" choices={options(p.accounts)}/>
    <Field name="date" label="Actual payment date" type="date" value={date>p.end?p.end:date<p.start?p.start:date}/>
    <Field name="reference" label="Bank or cash payment reference" maxLength={160}/>
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="confirmed" value="yes" required/>I confirm the money was actually paid.</label>
   </FinanceForm></div>}
  </details>}
  {!!row.payments.length&&<details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-bold">Payment history ({row.payments.length})</summary><div className="mt-2 space-y-2">{row.payments.map(payment=><div key={payment.id} className="flex flex-wrap justify-between gap-2 text-sm"><span>{payment.date} · {payment.reference}</span><span className="font-semibold">{currency(payment.amount)} · {payment.status}</span></div>)}</div></details>}
 </article>;
}
export function StaffPayroll({p,paymentMode=false}:{p:OperationProps;paymentMode?:boolean}){
 const today=financeDate();
 const [month,setMonth]=useState(today.slice(0,7));
 const [page,setPage]=useState(0);
 const result=useFinanceData<Salary[]>(p.call,"payroll","list",{month:month+"-01",offset:page*50},p.refresh);
 return <section className={card}>
  <h2 className="text-xl font-black">{paymentMode ? "Record a salary payment" : "Staff salaries & other payments"}</h2>
  {paymentMode&&<p className="text-sm text-slate-700">Choose the salary month, then open “Record actual payment” next to the staff member. If needed, set their monthly salary first.</p>}
  <p className="text-sm text-slate-700">Manage monthly remuneration using your existing staff register. Record actual payments once; the same finance transaction appears under Staff salaries in Income &amp; Expenses. Existing expense approval and reconciliation rules still apply. Attendance never adjusts pay automatically.</p>
  <label className="grid max-w-xs gap-1 text-sm font-bold">Salary month<input type="month" max={today.slice(0,7)} value={month} onChange={event=>{if(event.target.value){setMonth(event.target.value);setPage(0);}}} className="min-h-11 rounded-xl border px-3"/></label>
  <LoadingState {...result}/>
  {result.data&&<>
    {result.data.length===0&&<p className="text-sm">No staff records for this campus and month.</p>}
    {result.data.slice(0,50).map(row=><PayRow key={month+row.staff_id+str(row.id)} p={p} row={row} month={month}/>)}
    {(page>0||result.data.length>50)&&<nav aria-label="Salary record pages" className="flex justify-between"><button className={secondary} type="button" disabled={!page} onClick={()=>setPage(n=>n-1)}>Previous</button><button className={secondary} type="button" disabled={result.data.length<=50} onClick={()=>setPage(n=>n+1)}>Next</button></nav>}
  </>}
 </section>;
}
