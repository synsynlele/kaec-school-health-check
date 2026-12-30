import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
const nowMs=Date.parse("2026-10-19T07:45:00Z");
class ClockDate extends Date { constructor(...args){super(...(args.length?args:[nowMs]));} static now(){return nowMs;} }
const compile=path=>ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const guidance={},gateModule={},saveModule={};
vm.runInNewContext(compile("src/lib/khpos/ops/attendance-guidance.ts"),{exports:guidance,Intl,Date:ClockDate});
vm.runInNewContext(compile("src/lib/khpos/ops/attendance-refresh.ts"),{exports:gateModule});
vm.runInNewContext(compile("src/lib/khpos/ops/attendance-save.ts"),{exports:saveModule,fetch:(...args)=>fetch(...args),AbortSignal,Error});
const gate=gateModule.createAttendanceRefreshGate(),old=gate.startRead();
assert(gate.beginWrite());assert.equal(gate.startRead(),null);assert.equal(gate.beginWrite(),false);assert.equal(gate.canApplyRead(old),false);
gate.finishWrite();assert.equal(gate.canApplyRead(old),false);const recent=gate.startRead();assert(gate.canApplyRead(recent));
const coalesced=gateModule.createAttendanceRefreshGate();
const first=coalesced.startCoalescedRead();
assert(first!==null);
for(let i=0;i<10;i++) assert.equal(coalesced.startCoalescedRead(),null,"Concurrent refreshes share one in-flight read");
assert(coalesced.beginWrite());
coalesced.finishWrite();
const postWrite=coalesced.startCoalescedRead();
assert(postWrite!==null,"Write invalidation permits a fresh read");
coalesced.finishRead(first);
assert.equal(coalesced.startCoalescedRead(),null,"Old completion cannot clear new read");
coalesced.finishRead(postWrite);
assert(coalesced.startCoalescedRead()!==null,"Later refresh stays available");
for(const tab of ["day","leaders"])assert.equal(gateModule.needsTeachingAssignments(tab,true),false,"No academic RPC for attendance or leadership");
for(const tab of ["lessons","exams","hqls"])assert.equal(gateModule.needsTeachingAssignments(tab,true),true,"Academic actions retain assignments");
assert.equal(gateModule.needsTeachingAssignments("lessons",false),false);
let refreshes=0,scheduled=0;const timers=new Map();
const burst=gateModule.createActivityBurstRefresh((callback,delay)=>{assert.equal(delay,400);timers.set(++scheduled,callback);return scheduled;}, id=>timers.delete(id),()=>refreshes++);
for(let i=0;i<12;i++)burst.request();
assert.equal(scheduled,1,"Twelve activity notifications schedule exactly one alert request");
timers.get(1)();timers.delete(1);assert.equal(refreshes,1);
burst.request();assert.equal(scheduled,2);burst.dispose();assert.equal(timers.size,0,"Unmount cancels scheduled request");
const refs=[],states=[];let cursor=0,refCursor=0,load,latest,delayed=null;
let snapshot={localDay:guidance.lagosLocalDay(nowMs),userId:"teacher",pilotEnabled:true,
 staff:{id:"staff",name:"Teacher Example",campusId:"campus"},campuses:[{id:"campus",name:"Campus"}],todayPresence:null,
 periods:[],observations:[],teamPresence:[],openClassSessions:[],openSchoolAttendance:[]};
const client={auth:{getSession:async()=>({data:{session:{access_token:"test"}}})}};
let requests=0, loseReply=false, loseWrite=false;
async function fetch(_url,options){
 requests++;
 if(options.method==="POST"){
  const body=JSON.parse(options.body);assert.equal(body.location.status,"captured");
  if(loseWrite)throw new TypeError("No connection");
  snapshot={...snapshot,todayPresence:body.mode==="school_in"?{id:"presence",campusId:"campus",in:new Date().toISOString(),out:null}: {...snapshot.todayPresence,out:new Date().toISOString()}};
  if(loseReply)throw new TypeError("Lost connection");
  return {ok:true,json:async()=>({ok:true,workspace:snapshot})};
 }
 const value=snapshot;
 if(delayed)return delayed.then(()=>({ok:true,json:async()=>({ok:true,workspace:value})}));
 return {ok:true,json:async()=>({ok:true,workspace:value})};
}
const exports={};
vm.runInNewContext(compile("src/components/khpos/ops/TodayAttendanceCard.tsx"),{exports,fetch,Date:ClockDate,Intl,window:{confirm:()=>true},require(name){
 if(name==="react/jsx-runtime")return jsx;
 if(name==="react")return {useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==="function"?initial():initial;return [states[i],value=>{states[i]=typeof value==="function"?value(states[i]):value;}];},useRef(initial){const i=refCursor++;return refs[i]??=( {current:initial});},useMemo:f=>f(),useCallback:f=>{load=f;return f;},useEffect:()=>{}};
 if(name==="next/link")return {default:"a"};
 if(name==="lucide-react")return new Proxy({},{get:()=>"span"});
 if(name==="@/lib/supabase/client")return {createBrowserSupabaseClient:()=>client};
 if(name==="@/lib/khpos/ops/action-events")return {announceKhposActivityChanged:()=>{},KHPOS_ACTIVITY_CHANGED:"changed"};
 if(name==="@/lib/khpos/ops/attendance-guidance")return guidance;
 if(name==="@/lib/khpos/ops/attendance-refresh")return gateModule;
 if(name==="@/lib/khpos/ops/attendance-save")return saveModule;
 if(name==="@/components/khpos/useAttendanceLocation")return {useAttendanceLocation:()=>({capture:async()=>({status:"captured",latitude:6.55,longitude:3.25,accuracy:5}),dialog:null})};
 if(name==="@/components/khpos/actionDestination")return {focusActionDestination:()=>{}};
 if(name==="@/components/khpos/AttendanceLocationEvidence")return {AttendanceLocationEvidence:"div"};
 if(name.endsWith("/ActionFeedback"))return {ActionFeedback:"aside"};
 if(name==="@/components/navigation/LoadingScreen")return {LoadingScreen:"div"};
 throw new Error(name);
}});
function render(){cursor=0;refCursor=0;latest=exports.TodayAttendanceCard({organisationId:"school"});return latest;}
function nodes(node){if(!node||typeof node!=="object")return [];return [node,...[node.props?.children].flat(Infinity).flatMap(nodes)];}
const rows=tree=>nodes(tree).filter(x=>typeof x.type==="function"&&x.type.name==="AttendanceRow");
render();await load();let tree=render();
assert(rows(tree).some(n=>n.props.step.kind==="school_in"));assert(!rows(tree).some(n=>n.props.step.kind==="school_out"));
assert(nodes(tree).some(n=>[n.props?.children].flat(Infinity).includes("Teacher Example")),"Staff identity is visibly rendered");
let release;delayed=new Promise(r=>{release=r;});const pendingRequests=requests;const staleLoad=load();await Promise.resolve();await Promise.resolve();
await Promise.all([load(),load(),load()]);assert.equal(requests,pendingRequests+1,"Repeated Today refresh while loading starts exactly one fetch");
await rows(tree).find(n=>n.props.step.kind==="school_in").props.onRecord("school_in",null);
release();await staleLoad;delayed=null;tree=render();
assert.equal(rows(tree).filter(n=>n.props.step.kind==="school_in").length,0,"Arrival action disappears immediately and cannot be restored by a stale read");
assert(rows(tree).some(n=>n.props.step.kind==="school_out"),"Departure replaces arrival");
loseReply=true;
await rows(tree).find(n=>n.props.step.kind==="school_out").props.onRecord("school_out",null);tree=render();
assert.equal(rows(tree).filter(n=>n.props.step.kind.startsWith("school")).length,0,"No school action remains after departure");
assert(nodes(tree).some(n=>n.props?.children==="School attendance completed"));
assert.equal(requests,5,"Interrupted school checkout sends one write and only one follow-up read");
assert(nodes(tree).some(n=>n.props?.notice==="School departure is already saved. Check the recorded time below."));
const init={method:"POST",headers:{Authorization:"Bearer test"}};
const before={...snapshot,todayPresence:null};
const after={...before,todayPresence:{id:"p",campusId:"campus",in:"2026-10-19T07:40:00Z",out:null}};
const input={url:"/presence",init,mode:"school_in",before,campus:"campus"};
async function recovery(workspace, first=503) {
 const methods=[];
 const fetch=async (_url,opts)=>{
  methods.push(opts.method??"GET");
  return methods.length===1 ? {ok:false,status:first,json:async()=>({error:"Posting unavailable"})} :
   {ok:true,json:async()=>({ok:true,workspace})};
 };
 let result,error;
 try{result=await saveModule.saveSchoolAttendance(input,fetch);}catch(e){error=e;}
 return {result,error,methods};
}
const confirmed=await recovery(after);
assert.equal(confirmed.result.workspace,after);
assert.deepEqual(confirmed.methods,["POST","GET"]);
for(const other of [before,{...after,localDay:"2026-10-20"},{...after,userId:"someone-else"},
 {...after,todayPresence:{...after.todayPresence,campusId:"another-campus"}}]){
 const unconfirmed=await recovery(other);
 assert(unconfirmed.error instanceof saveModule.AttendanceSaveUnconfirmed);
 assert.deepEqual(unconfirmed.methods,["POST","GET"]);
}
const explicit=await recovery(after,403);
assert.match(explicit.error.message,/Posting unavailable/);
assert.deepEqual(explicit.methods,["POST"],"Explicit denials never initiate a recovery write or read");

snapshot={...snapshot,todayPresence:null};
await load();
tree=render();
loseWrite=true;
const previousRequests=requests;
await rows(tree).find(n=>n.props.step.kind==="school_in").props.onRecord("school_in",null);
tree=render();
const blocked=rows(tree).find(n=>n.props.step.kind==="school_in");
assert(blocked.props.busy,"School attendance is disabled until the current record is checked");
await blocked.props.onRecord("school_in",null);
assert.equal(requests,previousRequests+2,"No second write from an unconfirmed attempt");
const statusControl=nodes(tree).find(n=>n.props?.children==="Check attendance status");
assert(statusControl);
await load();
tree=render();
assert(!rows(tree).find(n=>n.props.step.kind==="school_in").props.busy);
assert(!nodes(tree).some(n=>n.props?.children==="Check attendance status"));
console.log("Attendance screen lifecycle passed: staff name, arrival→departure→completed, location in quick actions, write lock and delayed stale GET rejection.");
