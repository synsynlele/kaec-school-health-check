import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import vm from "node:vm";
import * as zod from "zod";
const id=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [school,actor,campus,source,target,requestId,assignment]=[1,2,3,4,5,6,7].map(id);
let calls=[],allowed=true,lose=false;
const exports={},receipt={created:1,createdIds:[id(8)],requestId};
const db={rpc:async(name,args)=>{
 calls.push({name,args});
 if(!allowed)return {error:{code:"42501",message:"private detail"}};
 if(name==="khpos_teaching_assignment_rollover_preview")return {data:{token:"1".repeat(32),rows:[{sourceId:assignment,status:"ready"}]}};
 assert.equal(name,"khpos_teaching_assignment_rollover_apply");
 assert.deepEqual(Object.keys(args).sort(),["p_actor","p_school","p_campus","p_source","p_target","p_request","p_token","p_ids","p_scheme_source","p_scheme_reference","p_timetable_reference","p_expected_weeks"].sort());
 if(lose){lose=false;throw Error("Synthetic lost response");}
 return {data:receipt};
}};
vm.runInNewContext(ts.transpileModule(readFileSync("src/app/api/khpos/ops/teaching-assignment-rollover/[id]/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 exports,Response,require:name=>name==="zod"?zod:name.includes("auth")?{bearerTokenFromRequest:req=>req.headers.get("authorization"),verifyKhposAccessToken:async()=>({id:actor})}:{rosterServiceClient:()=>db}
});
const url="https://test.invalid",ctx={params:Promise.resolve({id:school})};
const post=(body,auth=true)=>exports.POST(new Request(url,{method:"POST",headers:auth?{authorization:"synthetic"}:{},body:JSON.stringify(body)}),ctx);
assert.equal((await post({action:"preview",campus,source,target},false)).status,401);
assert.equal(calls.length,0);
assert.equal((await post({action:"preview",campus,source,target})).status,200);
const cmd={action:"copy",campus,source,target,request:requestId,token:"1".repeat(32),ids:[assignment],schemeSource:"KSI",schemeReference:"New approved scheme",timetableReference:"New planned timetable",expectedWeeks:12,confirmed:true};
for(const bad of [{...cmd,confirmed:false},{...cmd,teacherAssignmentId:id(99)},{...cmd,schemeReference:""},{...cmd,expectedWeeks:0},{...cmd,ids:Array(26).fill(assignment)}])assert.equal((await post(bad)).status,400);
assert.equal(calls.length,1);
allowed=false;const denied=await post(cmd);assert.equal(denied.status,403);assert.doesNotMatch(JSON.stringify(await denied.json()),/private detail/);
allowed=true;lose=true;assert.equal((await post(cmd)).status,503);
const retry=await post(cmd);assert.equal(retry.status,200);assert.deepEqual((await retry.json()).result,receipt);
assert.equal(calls.at(-1).args.p_request,calls.at(-2).args.p_request);
console.log("Teaching assignment API: authenticated strict scope, actual reference fields, bounded reviewed selections, denial and same-key retry passed.");
