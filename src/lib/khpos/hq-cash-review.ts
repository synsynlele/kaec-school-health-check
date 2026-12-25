// Amounts are integer kobo. This module never treats an invoice, budget or
// prospective investment as cash. Assumptions are explicit and independent.
export const CASH_MAX = 100_000_000_000_000;
export const CASH_WEEKS = 13;
export type CashWeek = { inflow: number; outflow: number };
export type CashReviewInput = {
  asOf: string; periodStart: string; actualInflow: number; actualOutflow: number;
  unrestricted: number; restricted: number; reserve: number; evidence: string;
  forecast: CashWeek[];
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
  return {asOf:v.asOf,periodStart:v.periodStart,actualInflow:v.actualInflow,actualOutflow:v.actualOutflow,
    unrestricted:v.unrestricted,restricted:v.restricted,reserve:v.reserve,evidence:v.evidence.trim(),forecast};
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
