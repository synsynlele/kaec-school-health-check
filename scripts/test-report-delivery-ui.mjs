import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
const effects=[], timers=[], listeners={}, exports={}, timeouts=new Map();
let timeoutId=0, delayResponse, release;
const burstModule={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/khpos/ops/attendance-refresh.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:burstModule});
let cursor=0, state=[], requests=0;
const task={id:'owned-report',title:'Weekly class progress',period_start:'2026-10-22',period_end:'2026-10-28',due_at:'2026-10-28T16:00:00Z',status:'draft',canEdit:true,canReview:false};
const workspace={summary:{open:1,overdue:0,review:0},tasks:[task]};
const document={visibilityState:'visible',addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener:()=>{}};
const window={location:{search:''},setTimeout:(fn,ms)=>{timeouts.set(++timeoutId,{fn,ms});return timeoutId;},clearTimeout:id=>timeouts.delete(id),setInterval:(fn,ms)=>{timers.push({fn,ms});return 1;},clearInterval:()=>{},addEventListener:(key,fn)=>listeners[key]=fn,removeEventListener:()=>{}};
const PaginationMock=({items,renderItem,renderPage})=>{const rows=items??[];return renderPage?renderPage(rows):rows.map((item,index)=>renderItem?.(item,index,rows));};
const compiled=ts.transpileModule(fs.readFileSync('src/components/khpos/ReportsWorkspace.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
class CustomEvent {constructor(type,init){this.type=type;this.detail=init.detail;}}
vm.runInNewContext(compiled,{exports,Date,URLSearchParams,window,document,CustomEvent,fetch:async()=>{requests++;const value=delayResponse?{...workspace,summary:{...workspace.summary,open:99}}:workspace;if(delayResponse)await delayResponse;return {ok:true,json:async()=>({workspace:value})};},require(name){
 if(name==='react/jsx-runtime')return jsx;
 if(name==='react')return {useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v];},useRef:x=>({current:x}),useCallback:f=>f,useEffect:fn=>effects.push(fn)};
 if(name==='./TapChoices')return {TapChoices:()=>null};
 if(name==='@/lib/khpos/writing-assistant')return {composeSchoolReport:()=>''};
 if(name==='@/lib/khpos/quick-forms'){const mod={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/khpos/quick-forms.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:mod});return mod;}
 if(name==='next/link')return {default:'a'};
 if(name==='@/lib/supabase/client')return {createBrowserSupabaseClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}})};
 if(name==='@/lib/khpos/ops/attendance-refresh')return burstModule;
 if(name==='@/lib/khpos/ops/action-events')return {KHPOS_ACTIVITY_CHANGED:'changed'};
 if(name.endsWith("/ActionFeedback"))return {ActionFeedback:"aside"};
 if(name==="@/components/khpos/ops/CustodianInvestorReportsPanel")return {CustodianInvestorReportsPanel:()=>null};
 if(name==="@/components/khpos/RecordPagination")return {RecordPagination:PaginationMock};
 if(name==="@/components/navigation/LoadingScreen")return {LoadingScreen:"div"};
 throw new Error(name);
}});
function nodes(n){if(Array.isArray(n))return n.flatMap(nodes);if(n?.type===PaginationMock)return nodes(PaginationMock(n.props));return !n||typeof n!=='object'?[]:[n,...[n.props?.children].flat(Infinity).flatMap(nodes)];}
state[0]=workspace;
const tree=exports.ReportsWorkspace({organisationId:'school',compact:true});
const all=nodes(tree);
assert.ok(all.some(n=>n.props.children===task.title),'Today shows actual task title');
assert.ok(all.some(n=>n.props.href==='/khpos/school/reports?report=owned-report'),'Today links directly to the owned report');
assert.ok(all.some(n=>n.props.children==='Complete report'));
for(const effect of effects)effect();
assert.equal(timers[0].ms,30000);
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const flushBurst=async()=>{for(const [id,t] of [...timeouts])if(t.ms===400){timeouts.delete(id);t.fn();}await settle();};
const scheduledBursts=()=>[...timeouts.values()].filter(t=>t.ms===400).length;
timers[0].fn();await flushBurst();assert.equal(requests,1,'Visible app refreshes without navigation');
document.visibilityState='hidden';timers[0].fn();await flushBurst();assert.equal(requests,1,'Hidden app does not poll');
document.visibilityState='visible';listeners.visibilitychange();listeners.focus();for(let i=0;i<6;i++)listeners.changed(new CustomEvent('changed',{detail:{organisationId:'school'}}));
assert.equal(scheduledBursts(),1,'Visibility, focus and six mutation events share one scheduled read');
await flushBurst();assert.equal(requests,2,'Eight events produce one refresh within 400ms');
listeners.changed(new CustomEvent('changed',{detail:{organisationId:'other-school'}}));await flushBurst();assert.equal(requests,2);
delayResponse=new Promise(r=>{release=r});timers[0].fn();await flushBurst();assert.equal(requests,3);
listeners.changed(new CustomEvent('changed',{detail:{organisationId:'school'}}));
release();delayResponse=null;await settle();assert.equal(state[0].summary.open,1,'Stale in-flight read invalidated by a mutation before its queued refresh');
await flushBurst();assert.equal(requests,4,'Fresh same-school read runs after mutation');
console.log('Report delivery UI: direct tasks, visible 30-second refresh, 8→1 event refresh, stale mutation invalidation, hidden-tab suppression and school isolation passed.');

// A failed list refresh must not hide an acknowledgement from the actual reports endpoint.
{
  const { default: ts } = await import("typescript");
  const vm = await import("node:vm");
  const { readFileSync } = await import("node:fs");
  const path = "src/app/api/khpos/reports/route.ts";
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exported = {};
  let writes = 0, failRead = true, failWrite = false;
  const id = "11111111-2222-4333-8444-555555555555";
  vm.runInNewContext(code, { exports: exported, URL, Error, require(name) {
    if (name === "next/server") return { NextResponse: { json: (body, init) => Response.json(body, init) } };
    if (name === "@/lib/http") return { UUID_RE: /^[a-f0-9-]{36}$/i };
    if (name === "@/lib/khpos/auth") return {
      bearerTokenFromRequest: () => "fixture", verifyKhposAccessToken: async () => ({ id }), KhposAuthError: class extends Error {},
    };
    if (name === "@/lib/khpos/reports") return {
      reportAction: async () => { if (failWrite) throw new Error("Report changed; reopen before saving."); writes++; return id; },
      getReports: async () => { if (failRead) throw new Error("View unavailable"); return { items: [] }; },
    };
    throw Error(name);
  } });
  const req = (suffix = "") => new Request("https://local.test/api/khpos/reports?school=" + id + suffix, {
    method: "POST", body: JSON.stringify({ mode: "save", id, payload: { note: "Fixture" } }),
  });
  const committed = await exported.POST(req());
  assert.equal(committed.status, 200);
  assert.deepEqual(await committed.json(), { id, workspace: null, saved: true });
  assert.equal(writes, 1);
  assert.equal((await exported.POST(req("&report=bad"))).status, 400);
  assert.equal(writes, 1, "Invalid view parameters must be rejected before a report write");
  failWrite = true;
  const rejected = await exported.POST(req());
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /reopen before saving/);
  assert.equal(writes, 1);
  failRead = false; failWrite = false;
  assert.deepEqual(await (await exported.POST(req())).json(), { id, workspace: { items: [] } });
  console.log("Reports endpoint: committed save acknowledgement survives a failed list read; invalid parameters and stale writes do not mutate.");
}
