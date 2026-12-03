import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const organisation = "school-a";
const owner = "custodian";
const teacher = "teacher";
const guardian = "guardian";
const policies = [];
const mappings = [];
const versions = [];
const policyEvents = [];
const roleRows = [
  { id: "custodian-role", organisation_id: organisation, status: "active", code: "SCHOOL_CUSTODIAN", title: "Custodian" },
  { id: "guardian-role", organisation_id: organisation, status: "active", code: "SCHOOL_GUARDIAN", title: "Guardian" },
  { id: "teacher-role", organisation_id: organisation, status: "active", code: "TEACHER", title: "Teacher" },
  { id: "other-role", organisation_id: "school-b", status: "active", code: "TEACHER", title: "Other teacher" },
  { id: "inactive-role", organisation_id: organisation, status: "inactive", code: "OLD", title: "Inactive" },
];
const actorRoles = { [owner]: "SCHOOL_CUSTODIAN", [guardian]: "SCHOOL_GUARDIAN", [teacher]: "TEACHER" };
const governanceCalls = [];
const tables = { khpos_ops_policies: policies, khpos_ops_policy_roles: mappings, khpos_ops_roles: roleRows, khpos_ops_policy_versions: versions, khpos_ops_policy_events: policyEvents };
let sequence = 0;
function query(table) {
  const rows = tables[table] ?? [];
  let filters = [], count = false, head = false, write = null;
  function result() {
    if (write?.kind === "insert") {
      const row = { id: "policy-" + ++sequence, ...write.data };
      rows.push(row);
      return { data: [row], error: null };
    }
    if (write?.kind === "upsert") {
      for (const row of write.data) {
        const existing = rows.find((x) => x.policy_id === row.policy_id && x.role_id === row.role_id);
        if (existing) Object.assign(existing, row);
        else rows.push({ id: "mapping-" + ++sequence, ...row });
      }
      return { data: [], error: null };
    }
    const data = rows.filter((row) => filters.every((f) => f(row)));
    return { data: head ? null : data, count: count ? data.length : undefined, error: null };
  }
  const builder = {
    select(_columns, opts) { count = opts?.count === "exact"; head = Boolean(opts?.head); return this; },
    eq(key,value) { filters.push((row) => row[key] === value); return this; },
    in(key,values) { filters.push((row) => values.includes(row[key])); return this; },
    neq(key,value) { filters.push((row) => row[key] !== value); return this; },
    gte() { return this; }, limit() { return this; }, order() { return this; },
    insert(data) { write = { kind:"insert",data }; return this; },
    upsert(data) { write = { kind:"upsert",data }; return this; },
    single() { const out = result(); return Promise.resolve({ ...out, data: out.data[0] }); },
    then(resolve, reject) { return Promise.resolve(result()).then(resolve,reject); },
  };
  return builder;
}
const admin = {
  from: query,
  async rpc(name, args) {
    if (name === "khpos_ops_govern_policy_server") {
      governanceCalls.push(args);
      return { data:"version-1", error:null };
    }
    assert.equal(name,"khpos_ops_get_library_server");
    const user = args.p_actor_user_id;
    if (args.p_organisation_id !== organisation || !actorRoles[user]) return { error:{message:"Active organisation membership and KHP-OS partnership are required."} };
    return { error:null, data: {
      organisation:{id:organisation,name:"Test school"}, membershipRole:"member", operatingRoleCodes:[actorRoles[user]],
      policies:policies.filter((x)=>x.organisation_id===organisation).map((p)=>({id:p.id,code:p.code,name:p.name,ownerLabel:p.owner_label,operatingSystem:p.operating_system,priority:p.priority,status:p.status,activeVersion:null,requiredForMyRole:false})),
      processes:[],tools:[],summary:{policyCount:policies.length},
    }};
  },
};
const source = fs.readFileSync("src/lib/khpos/ops/library.ts","utf8");
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports = {};
vm.runInNewContext(compiled,{
  exports, process:{env:{NEXT_PUBLIC_SUPABASE_URL:"https://test.invalid",SUPABASE_SERVICE_ROLE_KEY:"fixture"}},
  require(name) {
    if(name==="node:crypto") return {randomUUID:()=>"test-random-"+sequence};
    if(name==="@supabase/supabase-js") return {createClient:()=>admin};
    if(name.includes("master-policy-library")) return {KAEC_MASTER_POLICIES:{"SAF-P05":{purpose:"Master attendance policy"}}};
    if(name.includes("baselines")) return {getKaecPolicyBaseline:()=>({}),getKaecProcessBaseline:()=>({})};
    throw new Error("Unexpected import "+name);
  },
});
const input = {name:"Phone use policy", ownerLabel:"School Guardian", category:"CUL", priority:"C1"};
await assert.rejects(exports.registerCustomPolicy(organisation,teacher,input),/Only the School Custodian or School Guardian/);
await assert.rejects(exports.registerCustomPolicy("school-b",owner,input),/Active organisation membership/);
await assert.rejects(exports.registerCustomPolicy(organisation,owner,{...input,category:"unknown"}),/valid policy title/);
assert.equal(policies.length,0);
const registered = await exports.registerCustomPolicy(organisation,owner,input);
const id = registered.registeredPolicyId;
assert.equal(policies[0].status,"registered");
assert.equal(policies[0].organisation_id,organisation);
assert.equal(policies[0].operating_system,"student_culture_leadership");
assert.equal(versions.length,0);
assert.equal(governanceCalls.length,0);
await assert.rejects(exports.registerCustomPolicy(organisation,guardian,input),/already exists/);
await assert.rejects(exports.governPolicy(organisation,owner,id,"save",{}),/configure acknowledgement roles/);
await assert.rejects(exports.configureCustomPolicyRoles(organisation,teacher,id,{requiredRoleIds:[]}),/Only the School Custodian or School Guardian/);
await assert.rejects(exports.configureCustomPolicyRoles(organisation,guardian,id,{requiredRoleIds:["other-role"]}),/active roles from this school/);
await assert.rejects(exports.configureCustomPolicyRoles(organisation,guardian,id,{requiredRoleIds:["inactive-role"]}),/active roles from this school/);
assert.equal(mappings.length,0);
await exports.configureCustomPolicyRoles(organisation,guardian,id,{requiredRoleIds:["teacher-role"]});
assert.equal(mappings.length,3);
assert.equal(mappings.find((x)=>x.role_id==="teacher-role").requirement_type,"mandatory");
assert.equal(mappings.find((x)=>x.role_id==="guardian-role").requirement_type,"reference");
await exports.configureCustomPolicyRoles(organisation,owner,id,{requiredRoleIds:["guardian-role"]});
assert.equal(mappings.length,3);
assert.equal(mappings.find((x)=>x.role_id==="teacher-role").requirement_type,"reference");
await exports.governPolicy(organisation,owner,id,"save",{});
assert.equal(governanceCalls[0].p_actor_user_id,owner);
assert.equal(governanceCalls[0].p_policy_id,id);
assert.equal(governanceCalls[0].p_action,"save");
versions.push({id:"draft",policy_id:id,status:"draft",author_id:null});
await assert.rejects(exports.configureCustomPolicyRoles(organisation,guardian,id,{requiredRoleIds:[]}),/before starting the first draft/);
policies.push({id:"starter",organisation_id:organisation,code:"SAF-P05",name:"Arrival",owner_label:"School Guardian",operating_system:"safeguarding",priority:"C0",status:"registered"});
versions.push({id:"inherited-draft",policy_id:"starter",status:"draft",author_id:owner,standard_release_id:"release-1"});
assert.equal((await exports.getKhposOpsLibrary(organisation,owner)).policies.find(p=>p.id==="starter").adopted,false,"Untouched inherited starter is not an adopted policy");
policyEvents.push({organisation_id:organisation,policy_version_id:"inherited-draft",action:"edited"});
assert.equal((await exports.getKhposOpsLibrary(organisation,owner)).policies.find(p=>p.id==="starter").adopted,true,"School-authored change counts as adoption");
for (const path of [
  "src/components/khpos/ops/InstitutionalLibrary.tsx",
  "src/components/khpos/ops/PolicyGovernance.tsx",
  "src/app/api/khpos/ops/library/[id]/governance/route.ts",
]) {
  const src=fs.readFileSync(path,"utf8");
  const parsed=ts.createSourceFile(path,src,ts.ScriptTarget.Latest,true,path.endsWith(".tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.equal(parsed.parseDiagnostics.length,0,path+" syntax");
}
const ui=fs.readFileSync("src/components/khpos/ops/InstitutionalLibrary.tsx","utf8");
assert.match(ui,/Policy Centre/);
assert.match(ui,/Review due/);
assert.match(ui,/visiblePolicies\.map/);
const editor=fs.readFileSync("src/components/khpos/ops/PolicyGovernance.tsx","utf8");
assert.match(editor,/Revision history/);
assert.match(editor,/Save role requirements/);
assert.match(editor,/Approve and publish/);
for (const label of ["KAEC Policy Library","My School Policies","Awaiting Approval","Published to Parents & Learners","Adopt template","Available templates","Master library","Read master policy"]) assert(editor.includes(label),label+" missing");
assert.match(editor,/const available = templates\.filter\(item=>!adopted\(item\)\)/);
assert.match(editor,/libraryMode === "reference" \? templates : available/);
assert.match(editor,/Adopt and save school draft/);
assert.match(editor,/versions\.some\(v => v\.policy_id === item\.id && v\.status === "in_review"\)/);
assert.match(editor,/p\.versionId === item\.activeVersion\?\.id/);
assert.match(editor,/p\.parents !== "hidden" \|\| p\.learners !== "hidden"/);
assert.match(editor,/openPolicy\(item,view==="templates"&&!adopted\(item\)\)/);
assert.match(editor,/onSaved=\{setPublications\}/);
assert.match(ui,/initialEditId \|\| initialQuery \|\| initialCriticalOnly \? "school" : "templates"/);
assert.match(ui,/!canEditDocuments \|\| policyView==="school"/);
const family=fs.readFileSync("src/components/khpos/ops/FamilyPolicyPublication.tsx","utf8");
assert.match(family,/onSaved\?\.\(data\.publications\)/);
console.log("Policy Centre passed: custom registration, role authorization, school isolation, mandatory/reference selection, draft gate, frozen revision requirements and responsive discovery controls.");

const master = fs.readFileSync("src/lib/khpos/ops/master-policy-library.ts","utf8");
assert.equal((master.match(/^  "[A-Z]+-P\d+": \{/gm)||[]).length,56,"Master reference must contain 56 approved KNS policies");
const adoptionSql=fs.readFileSync("supabase/migrations/20261203100000_explicit_policy_template_adoption.sql","utf8");
assert.match(adoptionSql,/status in \('active','in_review'\)/);
assert.match(adoptionSql,/standard_release_id is null/);
assert.match(adoptionSql,/khpos_ops_policy_sources/);
assert.match(adoptionSql,/revoke all on function public\.khpos_ops_adopt_policy_template_server/);
assert.doesNotMatch(adoptionSql,/set status=\x27active\x27/);
