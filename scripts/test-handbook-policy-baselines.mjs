import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(path, imports={}) {
 const exports={};
 const code=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,require(name){if(Object.hasOwn(imports,name))return imports[name];throw new Error("Unexpected import "+name);}});
 return exports;
}
const source=load("src/lib/khpos/ops/handbook-policy-baselines.ts");
const {getKaecPolicyBaseline}=load("src/lib/khpos/ops/baselines.ts",{"./handbook-policy-baselines":source});
const get=code=>getKaecPolicyBaseline({code,name:"School policy",priority:"C0",ownerLabel:"School Guardian"});
assert.equal(Object.keys(source.HANDBOOK_POLICIES).length,35);
const discipline=get("CUL-P01");
assert(discipline.policyStatements.some(x=>x.includes("Pause → Ownership → Consequence → Reflection")));
assert(discipline.policyStatements.includes("I am a human in formation, not a score, label or problem to manage."));
assert(discipline.policyStatements.includes("I aim to leave people, projects and places stronger than I found them."));
assert(discipline.rules.some(x=>x.includes("collective punishment")));
assert(discipline.source.includes("Student Handbook"));
assert(get("PEO-P02").policyStatements.includes("No founder, leader, teacher or staff member is allowed to become the system."));
assert(get("ACD-P01").policyStatements.some(x=>x.includes("Full Illumination → Reflection/Integration")));
assert(get("ACD-P01").policyStatements.some(x=>x.includes("second trial is no longer a required stage")));
assert(get("FIN-P02").rules.some(x=>x.includes("not")&&x.includes("partner-school defaults")));
assert(get("SAF-P04").rules.some(x=>x.includes("latest")||x.includes("current approved device notice")));
assert.equal(get("CUL-CUSTOM-123").source,undefined);
for(const code of Object.keys(source.HANDBOOK_POLICIES)) {
 const p=get(code);
 assert(p.purpose.trim().length>=20);
 assert(p.scope.trim().length>=10);
 assert(p.source.length>5);
 for(const key of ["principles","policyStatements","rolesResponsibilities","rules","exceptions","escalation","recordsEvidence"]){
  assert(Array.isArray(p[key]),code+" missing "+key);
  assert(p[key].length<=30,code+" too many lines in "+key);
  assert(p[key].every(x=>typeof x==="string"&&x.length>=5&&x.length<=1000),code+" invalid line in "+key);
 }
 assert(p.policyStatements.length&&p.rules.length);
}
console.log("35 source-bound handbook templates preserve the Student Builder Code, staff code, restorative discipline, six-stage HQLS and school-specific notice boundaries.");
