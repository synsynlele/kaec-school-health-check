import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function extract(path, statement, predicate) {
  const source = ts.createSourceFile(path, fs.readFileSync(path,"utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let result;
  function visit(node) {
    if (statement(node) && predicate(node)) result = node;
    ts.forEachChild(node,visit);
  }
  visit(source);
  assert.ok(result, path);
  return result.getText(source);
}
const transpile = code => ts.transpileModule(code, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const hqPath="src/components/khpos/KaecHqWorkspace.tsx";
const hq = extract(hqPath, ts.isVariableDeclaration, node => node.name.getText()==="load");
const workPath="src/components/khpos/ops/MyWorkWorkspace.tsx";
const libraryEffect = extract(workPath, ts.isCallExpression, node => node.expression.getText()==="useEffect" && node.getText().includes("/api/khpos/ops/library/"));
const delay = () => new Promise(resolve => setTimeout(resolve,0));
const setters = ["setSnapshot","setAccess","setError","setReportDesk","setReportNotice","setSchoolDesk","setSchoolNotice"];
let calls=[], values={}, pending={};
const auth={auth:{getSession: async()=>({data:{session:{access_token:"synthetic-token"}}})}};
const response=(data,ok=true,status=200)=>({ok,status,json:async()=>data});
const hqLoad = new Function("client","fetch","useCallback", ...setters, transpile("const "+hq+";")+"\nreturn load;")(
  auth, (path,options)=>{
    assert.equal(options.headers.Authorization,"Bearer synthetic-token");
    calls.push(path);
    return new Promise(resolve=>{pending[path]=resolve});
  }, fn=>fn,...setters.map(name=>value=>{values[name]=value}));
const hqRun = hqLoad();
await delay();
assert.deepEqual(calls,["/api/khpos/hq"]);
pending["/api/khpos/hq"](response({ok:true,snapshot:{id:"fixture"}}));
await delay();
assert.deepEqual(calls,["/api/khpos/hq","/api/khpos/hq/reports","/api/khpos/hq/schools"],"both authorized desks start without waiting for one another");
pending["/api/khpos/hq/reports"](response({ok:false},false));
pending["/api/khpos/hq/schools"](response({ok:true,desk:{id:"supervision"}}));
await hqRun;
assert.equal(values.setReportDesk,null);
assert.deepEqual(values.setSchoolDesk,{id:"supervision"});
calls=[]; pending={};
const denied=hqLoad();
await delay();
pending["/api/khpos/hq"](response({ok:false},false,403));
await denied;
assert.deepEqual(calls,["/api/khpos/hq"],"denied HQ access never requests desks");
let fetched=0, library, errors=[];
function runLibrary(organisationId,libraryAttempt,libraryLoaded,allow=true) {
  return new Function("supabase","libraryAttempt","libraryLoaded","organisationId","setLibrary","setProcessError","fetch","useEffect",transpile(libraryEffect+";"))(
    auth,libraryAttempt,libraryLoaded,organisationId,value=>{library=value},e=>errors.push(e),
    async(path,options)=>{
      fetched++;
      assert.equal(path,"/api/khpos/ops/library/"+organisationId);
      assert.equal(options.headers.Authorization,"Bearer synthetic-token");
      return response(allow?{ok:true,library:{processes:[{code:"FIXTURE"}]}}:{ok:false,error:"Denied"},allow);
    },effect=>effect());
}
runLibrary("campus-a",0,false);await delay();assert.equal(fetched,0,"initial Today does not load process library");
runLibrary("campus-a",1,false);await delay();assert.equal(fetched,1);assert.equal(library.organisationId,"campus-a");
runLibrary("campus-a",1,true);await delay();assert.equal(fetched,1,"opening another process uses loaded library");
runLibrary("campus-b",0,false);await delay();assert.equal(fetched,1,"new context does not fetch until requested");
runLibrary("campus-b",1,false,false);await delay();assert.equal(fetched,2);assert.equal(errors.at(-1),"Denied");assert.equal(library.organisationId,"campus-a","denied context receives no process records");
runLibrary("campus-b",2,false,true);await delay();assert.equal(fetched,3);assert.equal(library.organisationId,"campus-b","explicit retry works");
const work=fs.readFileSync(workPath,"utf8");
assert.match(work,/libraryLoaded \? library\.data\.processes : \[\]/);
assert.match(work,/View approved operating process/);
assert.match(work,/Retry loading process/);
assert.match(work,/<TodayAttendanceCard/);
assert.match(work,/<FinanceTodayApprovals/);
assert.match(work,/<AnnouncementsWorkspace/);
assert.match(work,/<AssessmentTimetable/);
assert.match(work,/<SchoolPlan/);
const school=fs.readFileSync("src/components/khpos/ops/SchoolPlan.tsx","utf8");
assert.match(school,/plan\?\.canManage && !editing && <button[^]*?setSelectedGroup\(0\); setKind\("closure"\);[^]*?setEditing\("new"\)[^]*?Add midterm or holiday closure/);
const academic=fs.readFileSync("src/components/khpos/ops/AcademicDeliveryWorkspace.tsx","utf8");
assert.match(academic,/Timetable ready means periods are prepared, not that curriculum approval or learner publication is complete/);
assert.match(academic,/Review weekly timetable and publication/);
assert.match(academic,/Review midterm and holiday closures/);
const readiness=fs.readFileSync("src/components/khpos/ops/CampusReadinessWorkspace.tsx","utf8");
assert.match(readiness,/data\.campuses\.some\(campus => campus\.canManage\) && [^]*?Preparing for the next term/);
assert.match(readiness,/academic-delivery#teaching-assignments/);
console.log("Preparation workflow: on-demand scoped Today process requests and retries; HQ concurrent authorized desks with independent failure; urgent Today components remain; existing scoped term/calendar actions.");
