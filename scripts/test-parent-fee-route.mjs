import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as zod from "zod";
import * as crypto from "node:crypto";
import * as pdf from "pdf-lib";
const id=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [workspace,parentId,school,parent,learnerId,ksiLearner]=[1,2,3,4,5,6].map(id);
let calls=[],brandingCalls=0,denied=false,partial=false,malformed=false;
const row={id:ksiLearner,schoolId:school,school:"Synthetic School",name:"Synthetic Learner",admission:"SYN-1",through:"2026-12-24",total:150000,paid:25000,outstanding:125000,otherPaid:0,
 terms:[{term:"First Term",session:"2026/2027",total:50000,paid:25000,outstanding:25000},{term:"Second Term",session:"2026/2027",total:100000,paid:0,outstanding:100000}],enrolledTerm:"Second Term",enrolledSession:"2026/2027"};
const db={rpc:async(name,args)=>{
 calls.push({name,args});assert.equal(name,"khpos_parent_fee_totals_guarded");
 if(denied)return {error:{code:"42501",message:"Private denial details"}};
 return {data:partial?[]:malformed?[{...row,outstanding:null}]:[row]};
},from(table){assert.equal(table,"khpos_receipt_branding");brandingCalls++;return this;},select(){return this;},eq(name,value){assert.equal(name,"school_id");assert.equal(value,school);return this;},async maybeSingle(){return {data:null};}};
const compile=(file,requires)=>{
 const exports={};
 const javascript=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 // Run trusted compiled repo modules in the same JS realm as pdf-lib.
 // This avoids cross-realm Array validation in the PDF library.
 new Function("exports","require","process",javascript)(exports,requires,{env:{KSI_ROSTER_BRIDGE_KEY:"synthetic-bridge-key-for-tests-only-123"}});
 return exports;
};
const receipt=compile("src/lib/khpos/ops/fee-summary-receipt.ts",()=>pdf);
const route=compile("src/app/api/khpos/ops/parent-fees/route.ts",name=>name==="zod"?zod:name==="node:crypto"?crypto:name.includes("fee-summary")?receipt:{rosterServiceClient:()=>db});
const valid={workspace,parentId,parents:[{school,parent}],learners:[{id:ksiLearner,school,learner:learnerId}]};
const post=(body,key="synthetic-bridge-key-for-tests-only-123",marker="parent-learner-v1")=>route.POST(new Request("https://synthetic.invalid/fee",{method:"POST",headers:{authorization:"Bearer "+key,"x-khpos-fee-scope":marker},body:JSON.stringify(body)}));
assert.equal((await post(valid,"wrong-key")).status,403);
assert.equal((await post(valid,"synthetic-bridge-key-for-tests-only-123","legacy")).status,400);
assert.equal((await post({workspace,learners:valid.learners})).status,400); // prior deployed caller cannot bypass proof gate
assert.equal((await post({...valid,learners:[{...valid.learners[0],learner:null}]})).status,400);
assert.equal(calls.length,0);
const summary=await post(valid);assert.equal(summary.status,200);assert.equal(summary.headers.get("cache-control"),"private, no-store");assert.equal(summary.headers.get("x-khpos-fee-scope"),"parent-learner-v1");assert.equal((await summary.json()).fees[0].outstanding,125000);
assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)),{p_workspace:workspace,p_parent:parentId,p_parents:valid.parents,p_learners:valid.learners});
denied=true;assert.equal((await post(valid)).status,403);const deniedReceipt=await post({...valid,receipt:true});assert.equal(deniedReceipt.status,404);assert.equal(deniedReceipt.headers.get("x-khpos-fee-scope"),null);assert.doesNotMatch(await deniedReceipt.text(),/Private denial details/);
assert.equal(brandingCalls,0);denied=false;
partial=true;assert.equal((await post(valid)).status,503);assert.equal((await post({...valid,receipt:true})).status,404);assert.equal(brandingCalls,0);partial=false;
malformed=true;assert.equal((await post(valid)).status,503);assert.equal((await post({...valid,receipt:true})).status,404);assert.equal(brandingCalls,0);malformed=false;
const authorisedReceipt=await post({...valid,receipt:true});assert.equal(authorisedReceipt.status,200);assert.equal(authorisedReceipt.headers.get("content-type"),"application/pdf");
assert.equal(authorisedReceipt.headers.get("cache-control"),"private, no-store");assert.equal(authorisedReceipt.headers.get("x-khpos-fee-scope"),"parent-learner-v1");assert.equal(brandingCalls,1);
const doc=await pdf.PDFDocument.load(new Uint8Array(await authorisedReceipt.arrayBuffer()));assert.equal(doc.getPageCount(),1);
console.log("Parent fee guarded API + actual receipt PDF: old contract blocked before DB, proof-bearing caller accepted, complete authorized term breakdown, ambiguous/missing/malformed data unavailable, no branding/PDF on denial, no-store PDF produced.");
