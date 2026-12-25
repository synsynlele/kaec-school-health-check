// Corporate discretionary review only. A screen is not spending authorisation.
// Proposed Operation Compounding v1 screening weights, not a board resolution.
export const CAPITAL_THRESHOLD=70;
export const CAPITAL_FACTORS=[
 {key:"mission",label:"Mission & quality",weight:25},
 {key:"return",label:"Financial return",weight:25},
 {key:"execution",label:"Execution readiness",weight:20},
 {key:"leverage",label:"Scalable leverage",weight:15},
 {key:"resilience",label:"Risk resilience",weight:15},
] as const;
export const CAPITAL_UNITS=[
 {key:"partner_services",label:"Partner-school services"},
 {key:"khpos",label:"KHP-OS"},
 {key:"ksi_hqls",label:"KSI / HQLS"},
 {key:"emmanifest",label:"ẸMMANIFEST / Summit"},
 {key:"pipupath",label:"PipuPath"},
 {key:"nortnspoil",label:"Nortnspoil"},
 {key:"shared_hq",label:"Shared HQ"},
 {key:"kns_support",label:"KNS support (corporate-funded only)"},
] as const;
export const CAPITAL_STAGES=[
 {key:"protect",label:"Protect / improve"},
 {key:"validate",label:"Validate"},
 {key:"scale",label:"Scale"},
 {key:"maintain",label:"Maintain / hold"},
 {key:"exit",label:"Exit / redesign"},
] as const;
export const CAPITAL_GATES=[
 {key:"evidence",label:"Costed case and evidence"},
 {key:"legal",label:"Legal / contractual clearance"},
 {key:"quality",label:"Safeguarding, security and quality"},
] as const;
type Factor=(typeof CAPITAL_FACTORS)[number]["key"];
type Gate=(typeof CAPITAL_GATES)[number]["key"];
export type GateStatus="pending"|"pass"|"fail";
export type CapitalInput={
 title:string; ownerId:string; unit:(typeof CAPITAL_UNITS)[number]["key"];
 stage:(typeof CAPITAL_STAGES)[number]["key"]; kind:"discretionary"|"essential";
 amount:number; caseNote:string; alternative:string; risk:string; milestone:string; sources:string;
 gates:Record<Gate,GateStatus>; scores:Record<Factor,number|null>;
};
export type CapitalCash={id:string|null;asOf:string|null;status:"Missing"|"Unverified"|"Refresh needed"|"Below reserve"|"Ready for review";headroom:number|null};
export type CapitalScreen={verdict:"Ready for review"|"Input needed"|"Hold"|"Escalate essential";score:number|null;reasons:string[];cash:CapitalCash;ownerActive:boolean};
export type CapitalStatus="submitted"|"advanced"|"deferred"|"declined"|"escalated";
export type CapitalRow={id:string;input:CapitalInput;owner_id:string;created_by:string;created_at:string;status:CapitalStatus;
 reviewed_by:string|null;reviewed_at:string|null;review_note:string|null;review_screen:CapitalScreen|null;cash_review_id:string|null};
export type CapitalView=CapitalRow&{screen:CapitalScreen};
export const missingCapitalCash:CapitalCash={id:null,asOf:null,status:"Missing",headroom:null};
export function uuid(value:unknown):value is string {return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);}
function object(value:unknown,label:string):Record<string,unknown>{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid "+label+".");
 return value as Record<string,unknown>;
}
function content(value:unknown,label:string,min:number,max:number){
 if(typeof value!=="string"||value.trim().length<min||value.trim().length>max)throw new Error(label+" must contain "+min+"–"+max+" characters.");
 return value.trim();
}
export function validateCapitalInput(value:unknown):CapitalInput{
 const v=object(value,"proposal");
 const unit=CAPITAL_UNITS.find(c=>c.key===v.unit),stage=CAPITAL_STAGES.find(s=>s.key===v.stage);
 if(!unit||!stage||!uuid(v.ownerId)||(v.kind!=="discretionary"&&v.kind!=="essential"))throw new Error("Select an owner, business area, stage and request type.");
 if(typeof v.amount!=="number"||!Number.isSafeInteger(v.amount)||v.amount<=0||v.amount>100_000_000_000_000)throw new Error("Enter a positive incremental corporate funding amount in kobo.");
 const rawGates=object(v.gates,"gates"),rawScores=object(v.scores,"ratings");
 const gates={} as Record<Gate,GateStatus>,scores={} as Record<Factor,number|null>;
 for(const {key} of CAPITAL_GATES){
  const val=rawGates[key];
  if(val!=="pending"&&val!=="pass"&&val!=="fail")throw new Error("Select a status for every mandatory gate.");
  gates[key]=val;
 }
 for(const {key} of CAPITAL_FACTORS){
  const val=rawScores[key];
  if(val!==null&&(typeof val!=="number"||!Number.isInteger(val)||val<1||val>5))throw new Error("Ratings must be 1–5 or explicitly unassessed.");
  scores[key]=val;
 }
 return {title:content(v.title,"Title",4,140),ownerId:v.ownerId.toLowerCase(),unit:unit.key,stage:stage.key,kind:v.kind,amount:v.amount,
  caseNote:content(v.caseNote,"Investment case",15,1800),alternative:content(v.alternative,"Alternative (including wait)",10,600),
  risk:content(v.risk,"Downside and mitigation",10,800),milestone:content(v.milestone,"Milestone and stop criteria",10,800),
  sources:content(v.sources,"Evidence and gate references",15,1200),gates,scores};
}
export function capitalScore(input:CapitalInput){
 if(CAPITAL_FACTORS.some(f=>input.scores[f.key]===null))return null;
 return CAPITAL_FACTORS.reduce((sum,f)=>sum+(input.scores[f.key]??0)*f.weight,0)/5;
}
export function screenCapital(input:CapitalInput,cash:CapitalCash,ownerActive:boolean):CapitalScreen{
 const score=capitalScore(input),reasons:string[]=[];
 let hold=false,incomplete=false;
 if(!ownerActive){incomplete=true;reasons.push("An active accountable owner is required.");}
 for(const gate of CAPITAL_GATES){
  if(input.gates[gate.key]==="fail"){hold=true;reasons.push(gate.label+" has failed.");}
  else if(input.gates[gate.key]!=="pass"){incomplete=true;reasons.push(gate.label+" is not cleared.");}
 }
 if(cash.status==="Below reserve"){hold=true;reasons.push("Latest verified forecast falls below the reserve floor.");}
 else if(cash.status!=="Ready for review"||cash.headroom===null){incomplete=true;reasons.push("A current independently verified corporate cash review is required.");}
 else if(input.amount>cash.headroom){hold=true;reasons.push("Requested incremental commitment exceeds screened corporate headroom.");}
 if(score===null){incomplete=true;reasons.push("Complete the five evidence-based ratings.");}
 else if(score<CAPITAL_THRESHOLD){hold=true;reasons.push("Score falls below the proposed 70/100 review threshold.");}
 const verdict=input.kind==="essential"?"Escalate essential":hold?"Hold":incomplete?"Input needed":"Ready for review";
 if(input.kind==="essential")reasons.unshift("Essential obligations follow the authorised emergency/continuity governance process, not comparative discretionary approval.");
 return {verdict,score,reasons,cash,ownerActive};
}
export function permittedCapitalDecision(row:CapitalRow,screen:CapitalScreen,actor:string,decision:unknown){
 if(row.status!=="submitted"||actor===row.created_by||actor===row.owner_id)return false;
 if(row.input.kind==="essential")return decision==="escalated";
 return decision==="deferred"||decision==="declined"||(decision==="advanced"&&screen.verdict==="Ready for review");
}
