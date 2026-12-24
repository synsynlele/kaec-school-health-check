import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const read=n=>readFileSync("supabase/migrations/"+n+".sql","utf8");
const base=read("20260924172154_khpos_ops_o12_academic_delivery"), lifecycle=read("20261014220000_khpos_academic_record_lifecycle"), terms=read("20261224150000_academic_term_scope_guard"), roll=read("20261224160000_timetable_term_rollover");
function fn(sql,name){
 const pattern=new RegExp("create (?:or replace )?function "+name.replace(".","\\.")+"\\(");
 const start=sql.search(pattern);assert.ok(start>=0,name);
 const body=sql.slice(start),delimiter=body.match(/as\s+(\$\$|\$function\$)/i)[1];
 return body.slice(0,body.indexOf(delimiter+";",body.indexOf(delimiter)+delimiter.length)+delimiter.length+1);
}
const id=n=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [school,foreign,sourceCampus,otherCampus,guardian,otherGuardian,teacher,expired,source,target,otherTarget,activeTeacher,expiredTeacher,unit,slot,oldA,oldB,oldC,oldD]=Array.from({length:19},(_,i)=>id(i+1));
const db=new PGlite(),q=(s,a=[])=>db.query(s,a),v=async(s,a=[]) => (await q(s,a)).rows[0].v;
const scope=[guardian,school,sourceCampus,source,target];
const simplePreview=(a=scope)=>v("select public.khpos_simple_term_setup_preview($1,$2,$3,$4,$5) v",a);
const simpleApply=(req,token,a=scope)=>v("select public.khpos_simple_term_setup_apply($1,$2,$3,$4,$5,$6,$7) v",[...a,req,token]);
try {
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema auth; create schema khpos_private;
 create table auth.users(id uuid primary key);
 create table organisations(id uuid primary key,status text,partner_status text,partner_entitlements text[]);
 create table organisation_memberships(organisation_id uuid,user_id uuid,status text,role text);
 create table khpos_ops_campuses(id uuid primary key,organisation_id uuid,status text,name text);
 create table khpos_ops_units(id uuid primary key,organisation_id uuid,campus_id uuid,status text);
 create table khpos_ops_roles(id uuid primary key,organisation_id uuid,status text,code text);
 create table khpos_ops_role_assignments(id uuid primary key,user_id uuid,role_id uuid,status text,campus_id uuid,unit_id uuid,start_date date,end_date date);
 create table khpos_ops_staff(organisation_id uuid,user_id uuid,status text,display_name text);
 create table khpos_ops_teaching_pilot_settings(organisation_id uuid,enabled boolean);
 create table khpos_class_subject_catalog(organisation_id uuid,campus_id uuid,available boolean,label text,section text);
 `);
 await db.exec(base.slice(base.indexOf("create table if not exists public.khpos_ops_academic_terms"),base.indexOf("create table if not exists public.khpos_ops_academic_debt")));
 await db.exec("create table khpos_ops_academic_debt(id uuid primary key);create table khpos_ops_academic_observations(id uuid primary key);");
 await db.exec(base.slice(base.indexOf("create table if not exists public.khpos_ops_academic_events"),base.indexOf("create or replace function khpos_private.ops_academic_has_membership")));
 for(const n of ["ops_academic_has_membership","ops_academic_member_role","ops_academic_actor_has_role"])await db.exec(fn(base,"khpos_private."+n));
 await db.exec(fn(lifecycle,"khpos_private.ops_academic_can_plan"));
 await db.exec(fn(base,"khpos_private.ops_academic_can_monitor"));
 for(const n of ["term_scope_allowed","term_require_scope"])await db.exec(fn(terms,"khpos_private."+n));
 for(const n of ["timetable_rollover_scope","weekly_term_dates_overlap"])await db.exec(fn(roll,"khpos_private."+n));
 for(const n of ["khpos_ops_create_academic_stream_server","khpos_ops_academic_stream_action_server","khpos_ops_add_academic_target_server"])await db.exec(fn(base,"public."+n));
 await db.exec(`create table khpos_ops_class_periods(id uuid primary key default gen_random_uuid(),organisation_id uuid,stream_id uuid,weekday int,starts_at time,ends_at time,room_label text,is_active boolean default true,teaching_group_kind text,teaching_group_label text,parallel_block_label text,parallel_verified boolean default false,created_by uuid);`);
 await db.exec(fn(roll,"public.khpos_timetable_rollover_preview"));
 await db.exec(roll.slice(roll.indexOf("create table khpos_private.timetable_rollover_receipts"),roll.indexOf("revoke all on function khpos_private.timetable_rollover_scope")));
 await db.exec(fn(base,"public.khpos_ops_academic_term_action_server"));
 await db.exec("alter function public.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text) set schema khpos_private");

 await db.exec(read("20261224190000_teaching_assignment_rollover"));
 for(const org of [school,foreign]) await q("insert into organisations values($1,'active','active',array['khpos_core'])",[org]);
 for(const [campus,org] of [[sourceCampus,school],[otherCampus,school]])await q("insert into khpos_ops_campuses values($1,$2,'active','Synthetic campus')",[campus,org]);
 await q("insert into khpos_ops_units values($1,$2,$3,'active')",[unit,school,sourceCampus]);
 await q("insert into khpos_ops_teaching_pilot_settings values($1,true)",[school]);
 for(const [user,campus,code,assignment,end] of [[guardian,sourceCampus,"SCHOOL_GUARDIAN",id(25),null],[otherGuardian,otherCampus,"SCHOOL_GUARDIAN",id(26),null],[teacher,sourceCampus,"TEACHER",activeTeacher,null],[expired,sourceCampus,"TEACHER",expiredTeacher,"2026-01-01"]]){
  await q("insert into auth.users values($1)",[user]);
  await q("insert into organisation_memberships values($1,$2,'active','member')",[school,user]);
  await q("insert into khpos_ops_roles values($1,$2,'active',$3)",[user,school,code]);
  await q("insert into khpos_ops_role_assignments values($1,$2,$2,'active',$3,null,'2025-01-01',$4)",[assignment,user,campus,end]);
  await q("insert into khpos_ops_staff values($1,$2,'active','Synthetic staff')",[school,user]);
 }
 for(const [term,campus,code,start,end,status] of [[source,sourceCampus,"T1","2026-09-14","2026-12-18","active"],[target,sourceCampus,"T2","2027-01-11","2027-04-16","draft"],[otherTarget,otherCampus,"T2","2027-01-11","2027-04-16","draft"]]){
  await q("insert into khpos_ops_academic_terms(id,organisation_id,campus_id,session_label,term_code,term_name,start_date,end_date,status,created_by) values($1,$2,$3,'2026/2027',$4,$4,$5,$6,$7,$8)",[term,school,campus,code,start,end,status,guardian]);
 }
 for(const subject of ["Math","English","Science"])await q("insert into khpos_class_subject_catalog values($1,null,true,$2,'')",[school,subject]);
 await q("insert into khpos_class_subject_catalog values($1,$2,true,'JSS1','A')",[school,sourceCampus]);
 for(const [stream,subject,assignment] of [[oldA,"Math",activeTeacher],[oldB,"English",activeTeacher],[oldC,"Science",expiredTeacher],[oldD,"Absent catalogue",activeTeacher]]){
  await q("insert into khpos_ops_academic_delivery_streams(id,organisation_id,term_id,campus_id,unit_id,class_label,section_label,subject_label,subject_code,teacher_assignment_id,scheme_source,scheme_reference,scheme_version,timetable_reference,expected_weeks,status,created_by) values($1,$2,$3,$4,$5,'JSS1','A',$6,$6,$7,'manual','Old scheme','Old version','Old timetable',10,'active',$8)",[stream,school,source,sourceCampus,unit,subject,assignment,guardian]);
 }
 await q("insert into khpos_ops_class_periods(id,organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,parallel_verified) values($1,$2,$3,1,'08:30','10:00',true,'whole_class',false)",[slot,school,oldA]);
 await q("insert into khpos_ops_class_periods(id,organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,parallel_verified) values($1,$2,$3,1,'10:30','12:00',true,'whole_class',false)",[id(40),school,oldB]);
 const existing=await v("select public.khpos_ops_create_academic_stream_server($1,$2,$3,$4,$5,'JSS1','A','English','English',$6,'KSI','Genuine Term Two Scheme',null,'Existing draft plan',12) v",[guardian,school,target,sourceCampus,unit,activeTeacher]);

 const migration=read("20261224200000_simple_term_setup");
 const marker="do $migration$";
 await db.exec(migration.slice(0,migration.indexOf(marker)));
 // Actual canonical old stream/term and timetable functions, exercising only
 // their precise hooks in this focused database fixture. The full deployment
 // preflight validates all other migration hooks against the live catalog.
 const patchBody=migration.slice(migration.indexOf(marker));
 const selected=patchBody.match(/ original:=pg_get_functiondef[\s\S]*?execute changed;/g).filter(x=>/public\.khpos_timetable_rollover_preview|khpos_private\.khpos_ops_academic_term_action_server|public\.khpos_ops_academic_stream_action_server/.test(x));
 assert.equal(selected.length,7);
 await db.exec("do $migration$ declare original text; changed text; begin\n"+selected.join("\n")+"\nend $migration$;");
 const history=await v("select jsonb_agg(to_jsonb(s) order by id) v from khpos_ops_academic_delivery_streams s where term_id=$1",[source]);
 await db.exec("set role service_role");
 const before=await simplePreview();assert.equal(before.ready,2);assert.equal(before.review,2);assert.equal(before.sourceSlots,2);
 await assert.rejects(simplePreview([otherGuardian,...scope.slice(1)]),/does not permit/);
 await assert.rejects(simpleApply(id(42),"0".repeat(32)),/changed/);
 const receipt=await simpleApply(id(43),before.token);
 assert.equal(receipt.createdAssignments,1);assert.equal(receipt.preparedAssignments,2);assert.equal(receipt.copiedSlots,2);
 assert.deepEqual(await simpleApply(id(43),before.token),receipt);
 await assert.rejects(simpleApply(id(44),before.token),/changed/);
 const next=await simplePreview();assert.equal(next.ready,0);assert.equal(next.prepared,2);assert.equal(next.review,2);
 const repeated=await simpleApply(id(45),next.token);assert.equal(repeated.copiedSlots,0);assert.equal(repeated.createdAssignments,0);
 await db.exec("reset role");
 assert.deepEqual(await v("select jsonb_agg(to_jsonb(s) order by id) v from khpos_ops_academic_delivery_streams s where term_id=$1",[source]),history);
 assert.equal(await v("select count(*)::int v from khpos_ops_academic_weekly_targets"),0);
 assert.equal(await v("select count(*)::int v from khpos_ops_class_periods"),4);
 assert.equal(await v("select count(*)::int v from khpos_private.prepared_term_streams"),2);
 assert.equal(await v("select scheme_reference v from khpos_ops_academic_delivery_streams where id=$1",[existing]),"Genuine Term Two Scheme");
 assert.equal(await v("select status v from khpos_ops_academic_terms where id=$1",[target]),"draft");
 const newStream=await v("select id v from khpos_ops_academic_delivery_streams where term_id=$1 and subject_label='Math'",[target]);
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[newStream]),true);
 assert.equal(await v("select status v from khpos_ops_academic_delivery_streams where id=$1",[newStream]),"draft");
 await assert.rejects(q("select public.khpos_ops_academic_stream_action_server($1,$2,$3,'approve','Test')",[guardian,school,newStream]),/Link the actual approved scheme/);
 await assert.rejects(q("select public.khpos_ops_academic_stream_action_server($1,$2,$3,'approve','Test')",[guardian,school,existing]),/weekly target/);
 // Separate authorized term lifecycle action: old term must close first.
 await q("update khpos_ops_academic_terms set status='closed' where id=$1",[source]);
 await q("select khpos_private.khpos_ops_academic_term_action_server($1,$2,$3,'activate','Synthetic prepared schedule')",[guardian,school,target]);
 assert.equal(await v("select status v from khpos_ops_academic_terms where id=$1",[target]),"active");
 assert.equal(await v("select status v from khpos_ops_academic_delivery_streams where id=$1",[newStream]),"draft");
 // Current staff revocation must invalidate operational preparation.
 await q("update khpos_ops_role_assignments set status='ended' where id=$1",[activeTeacher]);
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[newStream]),false);
 await db.exec("set role authenticated");await assert.rejects(simplePreview(),/permission denied/);
 console.log("Simple term setup: one confirmed action reuses intact existing drafts and creates missing ones; guarded slots copy once; previous history and real curriculum approval are preserved; separate activation and teacher revocation passed.");
}finally{await db.close()}
