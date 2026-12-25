// Structured management reviews, never accounting entries or legal/equity actions.
export const CENTRES = [
 ["partner_services","Partner-school services"],["khpos","KHP-OS"],["ksi_hqls","KSI / HQLS"],
 ["emmanifest","ẸMMANIFEST / Summit"],["pipupath","PipuPath"],["nortnspoil","Nortnspoil"],
 ["shared_hq","Shared HQ"],["non_operating","Financing / non-operating"],["unallocated","Unallocated / other"],
] as const;
export const UNITS=CENTRES.slice(0,7);
export type Field={key:string;label:string;type:"text"|"note"|"month"|"date"|"money"|"signedMoney"|"optionalMoney"|"optionalSignedMoney"|"count"|"select"|"investment"|"campus";options?:readonly (readonly [string,string])[];hint?:string};
const f=(key:string,label:string,type:Field["type"],options?:Field["options"],hint?:string):Field=>({key,label,type,options,hint});
const opt=(...values:string[])=>values.map(v=>[v,v] as const);
const evidence=f("evidence","Evidence / source references","note",undefined,"Use document or reconciliation references, never credentials or banking details.");
export const MODULES={
 budget:{label:"Budget vs actual",scope:"finance",fields:[f("month","Budget month","month"),f("centre","Cost centre","select",CENTRES),f("receipts","Planned cash receipts (₦)","money"),f("payments","Planned cash payments (₦)","money"),evidence]},
 renewal:{label:"Recurring expenditure",scope:"finance",fields:[f("reference","Stable service reference (e.g. khpos-hosting)","text"),f("service","Service / supplier","text"),f("centre","Cost centre","select",CENTRES),f("currency","Contract currency","select",opt("NGN","USD","GBP","EUR")),f("price","Contract amount in selected currency","money"),f("estimate","Expected payment (₦, including fees)","money"),f("cadence","Billing frequency","select",opt("Weekly","Monthly","Quarterly","Termly","Yearly","Other")),f("due","Next renewal / payment date","date"),f("decision","Recommended action","select",opt("Retain","Renegotiate","Review","Cancel at permitted date","Closed")),f("basis","Exchange-rate / billing basis and action","note"),evidence]},
 investment:{label:"Investment performance",scope:"finance",fields:[f("proposal","Advanced capital proposal","investment"),f("month","Performance month","month"),f("authority","External approval reference","text"),f("approved","Authorised total commitment (₦)","money"),f("invested","Cumulative cash invested (₦)","money"),f("returned","Cumulative cash received from investment (₦)","money"),f("nopat","Period net operating profit after tax (₦; blank if unknown)","optionalSignedMoney"),f("capital","Period average invested capital (₦; blank if unknown)","optionalMoney"),f("milestone","Milestone status","select",opt("On track","At risk","Missed","Achieved","Closed")),f("due","Next review date","date"),f("action","Stop / improve / scale recommendation","note"),evidence]},
 portfolio:{label:"Portfolio intelligence",scope:"finance",fields:[f("month","Review month","month"),f("unit","Business unit","select",UNITS),f("stage","Recommended stage","select",opt("Protect","Validate","Scale","Maintain","Exit / redesign")),f("due","Next decision date","date"),f("action","Reason, resource decision and measurable milestone","note"),evidence]},
 growth:{label:"Revenue & growth",scope:"finance",fields:[f("month","Reporting month","month"),f("unit","Business unit","select",UNITS),f("opening","Opening paying customers","count"),f("acquired","New paying customers active at close","count"),f("lost","Lost opening customers","count"),f("qualified","Qualified leads in measured cohort","count"),f("converted","Converted leads from same cohort","count"),f("receipts","Actual customer cash receipts (₦)","money"),f("mrr","Contracted monthly recurring revenue (₦)","money"),f("marketing","Actual marketing cash spend (₦)","money"),f("due","Next review date","date"),f("action","Growth action and cohort definition","note"),evidence]},
 candidate:{label:"Summit co-founder pipeline",scope:"expansion",fields:[f("reference","Stable candidate reference (not contact details)","text"),f("name","Candidate display name or initials","text"),f("area","Proposed locality / contribution","text"),f("stage","Candidate stage","select",opt("Discovered","Screening","Leadership incubation","Investor preparation","Launch referral","On hold","Closed")),f("due","Next follow-up date","date"),f("action","Assessment and next milestone","note"),evidence]},
 independence:{label:"Campus independence",scope:"expansion",fields:[f("campus","Registered active KNS campus","campus"),f("year","Milestone year","select",opt("1","2","3")),f("due","Annual review / target date","date"),f("finance","Financial independence evidence status","select",opt("Not yet demonstrated","In progress","Demonstrated")),f("operations","Operational independence evidence status","select",opt("Not yet demonstrated","In progress","Demonstrated")),f("prior","Previously vested co-founder pool (basis points)","count"),f("proposed","Recommended additional vesting (basis points)","count"),f("authority","Signed vesting schedule reference","text"),f("action","Performance evidence, gaps and next action","note"),evidence]},
} as const satisfies Record<string,{label:string;scope:"finance"|"expansion";fields:Field[]}>;
export type Kind=keyof typeof MODULES;
export type ReviewInput=Record<string,string|number|null>;
export type ReviewRow={id:string;kind:Kind;subject:string;owner_id:string;input:ReviewInput;due_on:string|null;created_by:string;created_at:string;status:"submitted"|"verified"|"returned";reviewed_by:string|null;reviewed_at:string|null;review_note:string|null};
export function isKind(v:unknown):v is Kind{return typeof v==="string"&&Object.prototype.hasOwnProperty.call(MODULES,v);}
export function uuid(v:unknown):v is string{return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);}
export function monthValid(v:unknown):v is string{return typeof v==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);}
export function monthBounds(month:string){if(!monthValid(month))throw new Error("Choose a valid calendar month."); const [y,m]=month.split("-").map(Number);return {start:month+"-01",end:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};}
function validDate(v:unknown):v is string{if(typeof v!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
export function parseMoney(s:string,signed=false){if(!(signed?/^-?\d{1,12}(?:\.\d{1,2})?$/:/^\d{1,12}(?:\.\d{1,2})?$/).test(s.trim()))throw new Error("Enter exact amounts with up to two decimal places, including zero where confirmed.");const n=Math.round(Number(s)*100);if(!Number.isSafeInteger(n)||Math.abs(n)>100_000_000_000_000)throw new Error("Amount outside allowed range.");return n;}
export function validateInput(kind:Kind,value:unknown):ReviewInput{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Review input required.");
 const raw=value as Record<string,unknown>,out:ReviewInput={};
 for(const field of MODULES[kind].fields as readonly Field[]){
  let v=raw[field.key];const fail=()=>{throw new Error(field.label+": invalid or missing value.");};
  if((field.type==="optionalMoney"||field.type==="optionalSignedMoney")&&v===null){out[field.key]=null;continue;}
  if(["money","signedMoney","optionalMoney","optionalSignedMoney","count"].includes(field.type)){
   if(typeof v!=="number"||!Number.isSafeInteger(v)||Math.abs(v)>(field.type==="count"?100_000_000:100_000_000_000_000)||(!["signedMoney","optionalSignedMoney"].includes(field.type)&&v<0))fail();
  }else if(field.type==="month"){if(!monthValid(v))fail();}
  else if(field.type==="date"){if(!validDate(v))fail();}
  else if(field.type==="select"){if(!field.options?.some(o=>o[0]===v))fail();}
  else if(field.type==="investment"||field.type==="campus"){if(!uuid(v))fail();v=(v as string).toLowerCase();}
  else{if(typeof v!=="string"||v.trim().length<(field.type==="note"?10:2)||v.trim().length>(field.type==="note"?1800:140))fail();v=(v as string).trim();}
  out[field.key]=v as string|number|null;
 }
 if((kind==="candidate"||kind==="renewal")&&!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,79}$/.test(String(out.reference)))throw new Error("Reference must use letters, numbers, hyphens or underscores.");
 if(kind==="growth"&&(Number(out.lost)>Number(out.opening)||Number(out.converted)>Number(out.qualified)))throw new Error("Customer movement or same-cohort conversion is inconsistent.");
 if(kind==="investment"&&(Number(out.approved)<=0||(out.capital!==null&&Number(out.capital)<=0)))throw new Error("Authorised commitment must be positive; average invested capital must be positive when known.");
 if(kind==="renewal"&&out.currency==="NGN"&&Number(out.estimate)<Number(out.price))throw new Error("NGN expected payment must include at least the contract amount, unless the contract amount itself is revised.");
 if(kind==="independence"&&Number(out.prior)+Number(out.proposed)>2000)throw new Error("Previously vested plus proposed pool cannot exceed 20% (2,000 basis points).");
 return out;
}
export function subjectKey(kind:Kind,input:ReviewInput){
 switch(kind){
  case "budget":return String(input.month)+":"+input.centre;
  case "investment":return String(input.month)+":"+input.proposal;
  case "portfolio":case "growth":return String(input.month)+":"+input.unit;
  case "candidate":case "renewal":return String(input.reference).toLowerCase();
  case "independence":return String(input.campus)+":"+input.year;
 }
}
export function metrics(row:ReviewRow){
 const i=row.input,n=(key:string)=>Number(i[key]);
 if(row.kind==="growth")return {closing:n("opening")+n("acquired")-n("lost"),conversion:n("qualified")?n("converted")/n("qualified")*100:null,churn:n("opening")?n("lost")/n("opening")*100:null,cac:n("acquired")?n("marketing")/n("acquired"):null};
 if(row.kind==="investment")return {roic:i.nopat!==null&&i.capital!==null&&n("capital")?n("nopat")/n("capital")*100:null,netCash:n("returned")-n("invested"),overCommitment:n("invested")>n("approved")};
 return null;
}
export function budgetVariance(row:ReviewRow,actual:{inflow:number;outflow:number}|null){
 if(row.kind!=="budget"||row.status!=="verified"||!actual)return null;
 return {receipts:actual.inflow-Number(row.input.receipts),payments:actual.outflow-Number(row.input.payments)};
}
