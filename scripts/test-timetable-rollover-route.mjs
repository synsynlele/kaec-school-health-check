import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import vm from "node:vm";
import * as zod from "zod";
const id=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [school,actor,campus,source,target,requestId,period]=[1,2,3,4,5,6,7].map(id);
let calls=[],allowed=true,lose=false,confirmedReceipt=null;
const exports={};
const db={rpc:async(name,args)=>{
  calls.push({name,args});
  if(!allowed)return {error:{code:"42501",message:"private internal information"}};
  if(name==="khpos_timetable_rollover_options")return {data:[{id:campus}]};
  if(name==="khpos_timetable_rollover_preview")return {data:{token:"1".repeat(32),rows:[{sourceId:period,status:"ready"}]}};
  assert.equal(name,"khpos_timetable_rollover_apply");
  assert.deepEqual(Object.keys(args).sort(),["p_actor","p_campus","p_ids","p_request","p_school","p_source","p_target","p_token"].sort());
  confirmedReceipt??={copied:1,copiedIds:[id(8)],requestId:args.p_request};
  if(lose){lose=false;throw Error("Synthetic response loss after the database commit");}
  return {data:confirmedReceipt};
}};
vm.runInNewContext(ts.transpileModule(readFileSync("src/app/api/khpos/ops/timetable-rollover/[id]/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 exports, Response,require:name=>name==="zod"?zod:name.includes("auth")?{bearerTokenFromRequest:req=>req.headers.get("authorization"),verifyKhposAccessToken:async()=>({id:actor})}:{rosterServiceClient:()=>db}
});
const url="https://test.invalid/timetable",ctx={params:Promise.resolve({id:school})};
const post=(body,auth=true)=>exports.POST(new Request(url,{method:"POST",headers:auth?{authorization:"synthetic"}:{},body:JSON.stringify(body)}),ctx);
assert.equal((await exports.GET(new Request(url),ctx)).status,401);
assert.equal((await post({action:"preview",campus,source,target},false)).status,401);
assert.equal(calls.length,0);
assert.equal((await exports.GET(new Request(url,{headers:{authorization:"synthetic"}}),ctx)).status,200);
assert.equal((await post({action:"preview",campus,source,target})).status,200);
const request={action:"copy",campus,source,target,request:requestId,token:"1".repeat(32),ids:[period],confirmed:true};
assert.equal((await post({...request,confirmed:false})).status,400);
assert.equal((await post({...request,rows:[{teacher:"Untrusted client row"}]})).status,400);
assert.equal((await post({...request,campus:"invalid"})).status,400);
assert.equal(calls.length,2);
allowed=false;const denied=await post(request);assert.equal(denied.status,403);assert.doesNotMatch(JSON.stringify(await denied.json()),/private internal information/);
allowed=true;lose=true;assert.equal((await post(request)).status,503);
const retry=await post(request);assert.equal(retry.status,200);assert.deepEqual((await retry.json()).result,confirmedReceipt);
assert.equal(calls.at(-1).args.p_request,calls.at(-2).args.p_request);
console.log("Timetable rollover API: signed-in scope, explicit confirmation, no browser-supplied period data, denial redaction and same-key response-loss retry passed.");
