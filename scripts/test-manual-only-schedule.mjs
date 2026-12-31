import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {timingSafeEqual} from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import {z} from "zod";
import {PGlite} from "@electric-sql/pglite";
const compile=file=>ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [actor,school,campus,workspace,job,revision,sourceClass,classId,term,foreignCampus,foreignWorkspace,otherActor]=Array.from({length:12},(_,i)=>id(i+1));
const failNetwork=async()=>{throw new Error("Disabled scheduler attempted network access.");};
const cron={};
vm.runInNewContext(compile("src/app/api/khpos/ops/learner-roster/cron/route.ts"),{exports:cron,Response,Buffer,process:{env:{CRON_SECRET:"synthetic-only"}},fetch:failNetwork,require(name){assert.equal(name,"node:crypto");return {timingSafeEqual};}});
const request=(key)=>new Request("https://test.invalid",{headers:key?{Authorization:"Bearer "+key}:{}});
assert.equal((await cron.GET(request())).status,401);
assert.equal((await cron.GET(request("wrong"))).status,401);
const disabled=await cron.GET(request("synthetic-only"));assert.equal(disabled.status,200);assert.equal((await disabled.json()).automaticSync,false);

// Existing API requires verified actor, exact manageable campus and active KSI pairing.
const roster={};let denied=false,paired=true,actorSignedIn=true,scheduleCalls=[];
vm.runInNewContext(compile("src/app/api/khpos/ops/learner-roster/[id]/route.ts"),{
 exports:roster,Response,Buffer,URL,process:{env:{}},fetch:failNetwork,require(name){
  if(name==="node:crypto")return {timingSafeEqual};
  if(name==="zod")return {z};
  if(name==="@/lib/khpos/auth")return {bearerTokenFromRequest:()=>actorSignedIn?"synthetic":null,KhposAuthError:class extends Error{},verifyKhposAccessToken:async()=>({id:actor})};
  if(name==="@/lib/khpos/roster-schedule")return {
   rosterServiceClient:()=>({rpc:async(name,p)=>{assert.equal(name,"khpos_finance_register_server");assert.equal(p.p_actor,actor);assert.equal(p.p_school,school);return {data:{campuses:[{id:campus,canManage:!denied}]}};},from:()=>({select:()=>({eq(){return this;},maybeSingle:async()=>({data:paired?{external_tenant_id:workspace}:null})})})}),
   rosterSchedule:async(mapping,enabled)=>{scheduleCalls.push({mapping,enabled});return {enabled:false};},
   fetchRosterPage:failNetwork,
  };
  throw new Error(name);
 },
});
const call=(overrides={})=>roster.POST(new Request("https://test.invalid",{method:"POST",body:JSON.stringify({action:"schedule",campus,classId,sourceClass,term,...overrides})}),{params:Promise.resolve({id:school})});
assert.equal((await call({enabled:true})).status,400);
assert.equal((await call({campus:foreignCampus,enabled:false})).status,403);
denied=true;assert.equal((await call({enabled:false})).status,403);denied=false;
paired=false;assert.equal((await call({enabled:false})).status,409);paired=true;
actorSignedIn=false;assert.equal((await call({enabled:false})).status,401);actorSignedIn=true;
assert.equal(scheduleCalls.length,0);
assert.equal((await call({enabled:false})).status,200);
assert.deepEqual(JSON.parse(JSON.stringify(scheduleCalls)),[{mapping:{school_id:school,campus_id:campus,workspace_id:workspace,source_class_id:sourceClass,destination_class_id:classId,term_id:term},enabled:false}]);

// Apply actual original functions and permissions, followed by retirement migration.
const db=new PGlite();
await db.exec(`
 set timezone='UTC';create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create table public.organisations(id uuid primary key);
 create table public.khpos_ops_campuses(id uuid primary key);
 insert into auth.users values ('${actor}'),('${otherActor}');
 insert into organisations values ('${school}');
 insert into khpos_ops_campuses values ('${campus}'),('${foreignCampus}');
 create function public.khpos_family_sync_scope_server(uuid,uuid,uuid,boolean) returns jsonb language plpgsql as $$
 begin if $1 <> '${actor}' or $2 <> '${school}' or $3 <> '${campus}' then raise exception 'Denied' using errcode='42501'; end if;
 return jsonb_build_object('workspace','${workspace}'); end $$;
`);
for(const file of ["20261128040000_schedule_learner_roster_sync.sql","20261129190000_registry_automation.sql"])
 await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
await db.exec(`
 insert into learner_roster_sync_jobs(id,workspace_id,school_id,campus_id,source_class_id,destination_class_id,term_id,actor_id,enabled,revision)
 values ('${job}','${workspace}','${school}','${campus}','${sourceClass}','${classId}','${term}','${actor}',true,'${revision}');
 insert into khpos_registry_jobs(school_id,workspace_id,campus_id,actor_id,enabled,revision,last_run,last_status,review_count)
 values ('${school}','${workspace}','${campus}','${actor}',true,'${revision}','2026-12-01','Completed',7),
 ('${school}','${foreignWorkspace}','${campus}','${actor}',true,'${revision}','2026-12-01','Completed',8),
 ('${school}','${workspace}','${foreignCampus}','${actor}',true,'${revision}','2026-12-01','Completed',9);
`);
const before=(await db.query("select * from khpos_registry_jobs order by review_count")).rows;
const beforeRoster=(await db.query("select * from learner_roster_sync_jobs")).rows;
await db.exec(readFileSync("supabase/migrations/20261231074100_manual_only_registry_and_roster.sql","utf8"));
assert.deepEqual((await db.query("select * from khpos_registry_jobs order by review_count")).rows,before);
assert.deepEqual((await db.query("select * from learner_roster_sync_jobs")).rows,beforeRoster);
const schedule=(who=actor,which=campus,enabled="null")=>db.query(`select public.khpos_registry_schedule_server('${who}','${school}','${which}',${enabled}) as schedule`);
await db.exec("set role service_role");
await assert.rejects(db.query(`select public.run_ksi_roster_sync_page('${job}','${revision}','2026/27','[]')`),/permission denied/);
await assert.rejects(db.query(`select public.khpos_registry_run_page_server('${job}','${revision}','[]')`),/permission denied/);
await assert.rejects(schedule(otherActor,campus,"false"),/Denied/);
await assert.rejects(schedule(actor,foreignCampus,"false"),/Denied/);
await assert.rejects(schedule(actor,campus,"true"),/Automatic sync is disabled/);
assert.equal((await schedule()).rows[0].schedule.enabled,true);
assert.deepEqual((await schedule(actor,campus,"false")).rows[0].schedule,{enabled:false,lastRun:"2026-12-01T00:00:00+00:00",status:"Completed",reviewCount:7});
await db.exec("reset role");
const after=(await db.query("select * from khpos_registry_jobs order by review_count")).rows;
assert.deepEqual(after.slice(1),before.slice(1));assert.deepEqual({...after[0],enabled:true,revision},before[0]);
await db.exec("set role authenticated");
await assert.rejects(schedule(actor,campus,"false"),/permission denied/);
await db.exec("reset role");
await assert.rejects(db.query(`select public.run_ksi_roster_sync_page('${job}','${revision}','2026/27','[]')`),/Automatic sync is disabled/);
await db.close();
console.log("Legacy KHP-OS cron no-op, scoped settings, worker grants, unchanged migration rows, and preserved sync history passed.");
