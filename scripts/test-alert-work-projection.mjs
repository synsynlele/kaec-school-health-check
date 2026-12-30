import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const compile=path=>ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const load=(path,require)=>{const exports={};vm.runInNewContext(compile(path),{exports,require,process:{env:{NEXT_PUBLIC_SUPABASE_URL:"https://fixture.invalid",SUPABASE_SERVICE_ROLE_KEY:"fixture"}}});return exports;};
const school="school",actor="guardian",now=Date.parse("2026-12-30T11:00:00Z");
const submitted="2026-12-29T11:00:00Z";
const owned={id:"own",title:"Urgent blocked work",status:"blocked",priority:"critical",dueAt:submitted,blockedReason:"Needs review"};
const work=(id,owner,org=school)=>({id,title:"Verify "+id,organisation_id:org,status:"awaiting_verification",priority:"high",submitted_for_verification_at:submitted,owner_assignment_id:owner,process_id:null,campus_id:null,unit_id:null,checklist_template_id:null});
const fixtures={
 khpos_ops_work_items:[work("review","other"),work("self","self"),work("foreign","foreign","other-school"),work("wrong-role","wrong-role"),{id:"own",organisation_id:school,submitted_for_verification_at:null,status:"blocked"}],
 khpos_ops_role_assignments:[
  {id:"self",user_id:actor,role_id:"guardian-role",status:"active"},
  {id:"other",user_id:"teacher",role_id:"teacher-role",status:"active"},
  {id:"wrong-role",user_id:"foreign-user",role_id:"outside",status:"active"},
 ],
 khpos_ops_roles:[{id:"guardian-role",title:"Guardian",organisation_id:school,status:"active"},{id:"teacher-role",title:"Teacher",organisation_id:school,status:"active"},{id:"outside",organisation_id:"other-school",title:"Other",status:"active"}],
 khpos_ops_process_execution_profiles:[],
 khpos_ops_checklist_responses:[],khpos_ops_evidence:[],khpos_ops_work_record_requirements:[],khpos_ops_work_records:[]
};
let calls=[];
const client={
 async rpc(name,input){
  calls.push(name);
  assert.equal(input.p_actor_user_id??input.p_actor,actor);
  assert.equal(input.p_organisation_id??input.p_org,school);
  if(name==="khpos_ops_get_my_work_server")return {data:{items:[owned]},error:null};
  if(name==="khpos_ops_get_verification_routes_server")return {data:["review","self","foreign","wrong-role"].map(workItemId=>({workItemId,reviewerRoleTitle:"Guardian"})),error:null};
  throw Error(name);
 },
 from(table){
  calls.push(table);
  let rows=fixtures[table]??[];
  const q={select(){return q;},eq(k,v){rows=rows.filter(row=>row[k]===v);return q;},in(k,values){rows=rows.filter(row=>values.includes(row[k]));return q;},neq(k,v){rows=rows.filter(row=>row[k]!==v);return q;},order(){return q;},then(resolve){return Promise.resolve({data:rows,error:null}).then(resolve);}};
  return q;
 }
};
const service=load("src/lib/khpos/ops/work.ts",name=>{
 if(name==="@supabase/supabase-js")return {createClient:()=>client};
 if(name.endsWith("retry-transient-auth"))return {retryFutureIssuedJwtRead:operation=>operation()};
 throw Error(name);
});
const rules=load("src/lib/khpos/ops/attention-rules.ts",()=>({}));
function attention(serviceFunction){
 return load("src/lib/khpos/ops/attention.ts",name=>{
  if(name.endsWith("/work"))return {getKhposOpsWorkAttention:serviceFunction};
  if(name.endsWith("/issues"))return {getKhposOpsIssues:async()=>({items:[]})};
  if(name.endsWith("/decisions"))return {getKhposOpsDecisions:async()=>({items:[]})};
  if(name.endsWith("/meetings"))return {getMeetingAlerts:async()=>[]};
  if(name.endsWith("/availability"))return {getAvailabilityHandoffs:async()=>[]};
  if(name.endsWith("/record-links"))return {khposRecordHref:(_org,kind,id)=>kind+"/"+id};
  if(name.endsWith("/attention-rules"))return rules;
  throw Error(name);
 });
}
const full=await attention(service.getKhposOpsMyWork).getKhposAttention(school,actor,now,true,false);
const before=calls.slice();
calls=[];
const lite=await attention(service.getKhposOpsWorkAttention).getKhposAttention(school,actor,now,true,false);
assert.deepEqual(JSON.parse(JSON.stringify(lite)),JSON.parse(JSON.stringify(full)),"Alert-only projection must preserve exact notification list, summary, severity, dates and destination");
assert.deepEqual(JSON.parse(JSON.stringify(lite.items.map(i=>i.id))),["work:own","verification:review"],"Self, foreign school and wrong-role verification candidates remain invisible");
assert(calls.length<before.length);
assert(!calls.includes("khpos_ops_work_records")&&!calls.includes("khpos_ops_work_record_requirements")&&!calls.includes("khpos_ops_process_execution_profiles"),"Alerts never hydrate unused evidence or manual process options");
console.log("Identical scoped work/verification alert output: "+before.length+" full requests → "+calls.length+" projected requests.");
