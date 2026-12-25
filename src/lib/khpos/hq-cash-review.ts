// Amounts are integer kobo. This module never treats an invoice, budget or
// prospective investment as cash. Assumptions are explicit and independent.
export const CASH_MAX = 100_000_000_000_000;
export const CASH_WEEKS = 13;
export type CashWeek = { inflow: number; outflow: number };
export const CASH_COST_CENTRES = [
  {key:"partner_services",label:"Partner-school services"},
  {key:"khpos",label:"KHP-OS"},
  {key:"ksi_hqls",label:"KSI / HQLS"},
  {key:"emmanifest",label:"ẸMMANIFEST (including Summit)"},
  {key:"pipupath",label:"PipuPath"},
  {key:"nortnspoil",label:"Nortnspoil"},
  {key:"shared_hq",label:"Shared HQ and infrastructure"},
  {key:"non_operating",label:"Financing and non-operating flows"},
  {key:"unallocated",label:"Unallocated / other"},
] as const;
export type CostCentreKey = (typeof CASH_COST_CENTRES)[number]["key"];
export type CostCentreAllocation = CashWeek & {key:CostCentreKey};
export type CashReviewInput = {
  asOf: string; periodStart: string; actualInflow: number; actualOutflow: number;
  unrestricted: number; restricted: number; reserve: number; evidence: string;
  forecast: CashWeek[];
  allocations?: CostCentreAllocation[];
};
export type CashReview = {
  id: string; input: CashReviewInput; created_by: string; created_at: string;
  status: "submitted" | "verified" | "returned"; reviewed_by: string | null;
  reviewed_at: string | null; review_note: string | null;
};
export function lagosToday(now = Date.now()) {
  return new Date(now + 3600000).toISOString().slice(0, 10);
}
export function validCashDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}
function amount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= CASH_MAX;
}
export function parseNaira(value: string): number {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error("Enter each amount in naira, using 0 for a confirmed zero.");
  const kobo = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2,"0"));
  if (!amount(kobo)) throw new Error("Amount exceeds the supported limit.");
  return kobo;
}
export function validateCostCentreAllocation(value: unknown, actualInflow: number, actualOutflow: number): CostCentreAllocation[] {
  if (!Array.isArray(value) || value.length !== CASH_COST_CENTRES.length)
    throw new Error("Allocate every cost centre, including shared and unallocated flows.");
  const entries = new Map<CostCentreKey,CostCentreAllocation>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid cost centre entry.");
    const row = item as Record<string,unknown>;
    const centre = CASH_COST_CENTRES.find(c=>c.key===row.key);
    if (!centre || entries.has(centre.key) || !amount(row.inflow) || !amount(row.outflow))
      throw new Error("Each cost centre requires unique, valid receipts and payments.");
    entries.set(centre.key,{key:centre.key,inflow:row.inflow,outflow:row.outflow});
  }
  const ordered = CASH_COST_CENTRES.map(centre=>entries.get(centre.key)!);
  const totals = ordered.reduce((sum,row)=>({inflow:sum.inflow+row.inflow,outflow:sum.outflow+row.outflow}),{inflow:0,outflow:0});
  if (totals.inflow!==actualInflow || totals.outflow!==actualOutflow)
    throw new Error("Cost centre receipts and payments must each match the corporate actual totals exactly.");
  return ordered;
}
export function costCentreSummary(input: CashReviewInput) {
  if (!input.allocations) return null;
  const rows=validateCostCentreAllocation(input.allocations,input.actualInflow,input.actualOutflow)
    .map(row=>({...row,label:CASH_COST_CENTRES.find(c=>c.key===row.key)!.label,net:row.inflow-row.outflow}));
  const unallocated=rows.find(row=>row.key==="unallocated")!;
  return {rows,net:input.actualInflow-input.actualOutflow,hasUnallocated:unallocated.inflow!==0 || unallocated.outflow!==0};
}
export function validateCashReview(value: unknown, today = lagosToday()): CashReviewInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Missing cash review.");
  const v = value as Record<string, unknown>;
  if (!validCashDate(v.asOf) || !validCashDate(v.periodStart) || v.asOf > today || v.periodStart > v.asOf)
    throw new Error("Choose a valid actuals period ending on or before today.");
  if (!amount(v.actualInflow) || !amount(v.actualOutflow) || !amount(v.unrestricted) || !amount(v.restricted) || !amount(v.reserve))
    throw new Error("All actuals and reserve amounts must be nonnegative integer kobo.");
  if (typeof v.evidence !== "string" || v.evidence.trim().length < 15 || v.evidence.length > 1000)
    throw new Error("Provide a reconciliation or forecast evidence reference (15–1000 characters).");
  if (!Array.isArray(v.forecast) || v.forecast.length !== CASH_WEEKS) throw new Error("Enter all 13 forecast weeks.");
  const forecast = v.forecast.map((w: unknown) => {
    if (!w || typeof w !== "object" || Array.isArray(w)) throw new Error("Invalid forecast week.");
    const entry = w as Record<string,unknown>;
    if (!amount(entry.inflow) || !amount(entry.outflow)) throw new Error("Every forecast amount is required and must be nonnegative.");
    return {inflow:entry.inflow,outflow:entry.outflow};
  });
  const allocations=v.allocations===undefined?undefined:validateCostCentreAllocation(v.allocations,v.actualInflow,v.actualOutflow);
  return {asOf:v.asOf,periodStart:v.periodStart,actualInflow:v.actualInflow,actualOutflow:v.actualOutflow,
    unrestricted:v.unrestricted,restricted:v.restricted,reserve:v.reserve,evidence:v.evidence.trim(),forecast,...(allocations?{allocations}:{})};
}
export function cashPlan(input: CashReviewInput) {
  let closing = input.unrestricted;
  let minimum = closing;
  const weeks = input.forecast.map((week,index) => {
    const opening = closing;
    closing += week.inflow - week.outflow;
    minimum = Math.min(minimum,closing);
    const start = new Date(input.asOf + "T00:00:00Z");
    start.setUTCDate(start.getUTCDate()+1+index*7);
    const end = new Date(start); end.setUTCDate(end.getUTCDate()+6);
    return {...week,opening,closing,start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
  });
  return {net:input.actualInflow-input.actualOutflow,minimum,closing,weeks,
    projectedHeadroom:Math.max(0,minimum-input.reserve),belowReserve:minimum<input.reserve};
}
export function reviewReadiness(row: CashReview, today = lagosToday()) {
  const age = (Date.parse(today)-Date.parse(row.input.asOf))/86400000;
  if (row.status !== "verified" || !row.reviewed_by || row.reviewed_by === row.created_by) return "Unverified";
  if (!Number.isFinite(age) || age<0 || age>7) return "Refresh needed";
  return cashPlan(row.input).belowReserve ? "Below reserve" : "Ready for review";
}
