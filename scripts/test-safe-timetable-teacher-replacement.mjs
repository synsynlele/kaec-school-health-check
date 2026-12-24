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
 await db.exec(`create table khpos_ops_class_periods(id uuid primary key default gen_random_uuid(),organisation_id uuid,stream_id uuid,weekday int,starts_at time,ends_at time,room_label text,is_active boolean default true,teaching_group_kind text,teaching_group_label text,parallel_block_label text,parallel_verified boolean default false,parallel_verified_by uuid,parallel_verified_at timestamptz,created_by uuid);`);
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
 // Known historical label differences and actual verified parallel groups.
 await q("update khpos_class_subject_catalog set section='Junior' where campus_id=$1 and label='JSS1'",[sourceCampus]);
 for(const c of ['JSS2','JSS3']) await q("insert into khpos_class_subject_catalog values($1,$2,true,$3,'Junior')",[school,sourceCampus,c]);
 await q("insert into khpos_class_subject_catalog values($1,$2,true,'SS1','Senior')",[school,sourceCampus]);
 for(const subject of ['Yoruba','Physics','Government','English Language']) await q("insert into khpos_class_subject_catalog values($1,null,true,$2,'')",[school,subject]);
 await q("update khpos_class_subject_catalog set available=false where campus_id is null and label='English'");
 await q("update khpos_ops_academic_delivery_streams set section_label='Junior',subject_label='English Language' where id=$1",[existing]);
 // An existing future-term period remains from the first copy.
 await q("insert into khpos_ops_class_periods(organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,parallel_verified) values($1,$2,1,'10:30','12:00',true,'whole_class',false)",[school,existing]);
 await q("insert into khpos_private.prepared_term_streams(stream_id,school_id,campus_id,term_id,source_stream_id,teacher_assignment_id,unit_id,class_label,section_label,subject_label,subject_code,prepared_by) values($1,$2,$3,$4,$5,$6,$7,'JSS1','Junior','English Language','English',$8)",[existing,school,sourceCampus,target,oldB,activeTeacher,unit,guardian]);
 const teacher2=id(60),teacher2Role=id(61),teacher2Assign=id(62);
 await q("insert into auth.users values($1)",[teacher2]);
 await q("insert into organisation_memberships values($1,$2,'active','member')",[school,teacher2]);
 await q("insert into khpos_ops_roles values($1,$2,'active','TEACHER')",[teacher2Role,school]);
 await q("insert into khpos_ops_role_assignments values($1,$2,$3,'active',$4,null,'2025-01-01',null)",[teacher2Assign,teacher2,teacher2Role,sourceCampus]);
 await q("insert into khpos_ops_staff values($1,$2,'active','Synthetic second teacher')",[school,teacher2]);
 for(const [stream,cls,section,subject,assignment] of [[id(70),'JSS1 -3','Junior','Yoruba',activeTeacher],[id(71),'SS1','Senior B','Government',activeTeacher],[id(72),'SS1','Senior','Physics',teacher2Assign]]){
  await q("insert into khpos_ops_academic_delivery_streams(id,organisation_id,term_id,campus_id,unit_id,class_label,section_label,subject_label,subject_code,teacher_assignment_id,scheme_source,scheme_reference,scheme_version,timetable_reference,expected_weeks,status,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,null,$9,'manual','Old scheme','Old version','Old timetable',10,'closed',$10)",[stream,school,source,sourceCampus,unit,cls,section,subject,assignment,guardian]);
 }
 await q("insert into khpos_ops_class_periods(organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,parallel_verified) values($1,$2,5,'08:00','10:00',true,'whole_class',false)",[school,id(70)]);
 for(const [stream,group] of [[id(71),'Art'],[id(72),'Science']]) await q("insert into khpos_ops_class_periods(organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,teaching_group_label,parallel_block_label,parallel_verified,parallel_verified_by,parallel_verified_at) values($1,$2,3,'10:30','12:00',true,'department',$3,'SS1 Wednesday 2',true,$4,now())",[school,stream,group,guardian]);
 await q("update khpos_ops_academic_terms set status='closed' where id=$1",[source]);
 await q("update khpos_ops_academic_delivery_streams set status='closed' where term_id=$1",[source]);
 await q("update khpos_ops_academic_terms set status='active',start_date=((now() at time zone 'Africa/Lagos')::date+10),end_date=((now() at time zone 'Africa/Lagos')::date+100) where id=$1",[target]);
 // Make the historical source date relative to the active future term.
 await q("update khpos_ops_academic_terms set start_date=((now() at time zone 'Africa/Lagos')::date-100),end_date=((now() at time zone 'Africa/Lagos')::date-2) where id=$1",[source]);
 await db.exec(read("20261224230000_complete_term_timetable"));
 const get=()=>v("select public.khpos_complete_term_timetable_preview($1,$2,$3,$4,$5) v",scope);
 const apply=(key,token)=>v("select public.khpos_complete_term_timetable_apply($1,$2,$3,$4,$5,$6,$7) v",[...scope,key,token]);
 const history=await v("select jsonb_agg(to_jsonb(s) order by id) v from khpos_ops_academic_delivery_streams s where term_id=$1",[source]);
 const prevPeriods=await v("select jsonb_agg(to_jsonb(p) order by p.id) v from khpos_ops_class_periods p join khpos_ops_academic_delivery_streams s on s.id=p.stream_id where s.term_id=$1",[source]);
 // A genuine same-teacher overlap must block copying; no reliance on different class labels.
 await q("insert into khpos_ops_class_periods(id,organisation_id,stream_id,weekday,starts_at,ends_at,is_active,teaching_group_kind,parallel_verified) values($1,$2,$3,3,'10:30','12:00',true,'whole_class',false)",[id(90),school,oldA]);
 const clash=await get();assert.ok(clash.review>=2);assert.ok(clash.rows.some(r=>r.reason==="Conflicting prior timetable periods"));
 await q("delete from khpos_ops_class_periods where id=$1",[id(90)]);
 // A label alone cannot stand in for verified distinct groups.
 await q("update khpos_ops_class_periods set parallel_verified=false where stream_id=$1",[id(71)]);
 const unverified=await get();assert.ok(unverified.rows.some(r=>r.reason==="Prior parallel group was not verified"));assert.ok(unverified.review>=2);
 await q("update khpos_ops_class_periods set parallel_verified=true where stream_id=$1",[id(71)]);
 await db.exec("set role service_role");
 const before=await get();console.log(before.rows.map(r=>[r.oldClass,r.oldSubject,r.status,r.reason]));
 assert.equal(before.sourceSlots,5);assert.equal(before.already,1);assert.equal(before.ready,4);assert.equal(before.review,0);
 await assert.rejects(v("select public.khpos_complete_term_timetable_preview($1,$2,$3,$4,$5) v",[otherGuardian,...scope.slice(1)]),/does not permit/);
 await assert.rejects(apply(id(80),"0".repeat(32)),/changed/);
 const receipt=await apply(id(81),before.token);assert.equal(receipt.copiedSlots,4);assert.equal(receipt.already,5);assert.equal(receipt.review,0);
 assert.deepEqual(await apply(id(81),before.token),receipt);
 await assert.rejects(apply(id(82),before.token),/changed/);
 const replay=await get();assert.equal(replay.ready,0);assert.equal(replay.already,5);
 await db.exec("reset role");
 assert.deepEqual(await v("select jsonb_agg(to_jsonb(s) order by id) v from khpos_ops_academic_delivery_streams s where term_id=$1",[source]),history);
 assert.deepEqual(await v("select jsonb_agg(to_jsonb(p) order by p.id) v from khpos_ops_class_periods p join khpos_ops_academic_delivery_streams s on s.id=p.stream_id where s.term_id=$1",[source]),prevPeriods);
 assert.equal(await v("select count(*)::int v from khpos_ops_class_periods p join khpos_ops_academic_delivery_streams s on p.stream_id=s.id where s.term_id=$1 and p.parallel_verified and p.parallel_verified_by=$2",[target,guardian]),2);
 assert.equal(await v("select count(*)::int v from khpos_ops_academic_weekly_targets"),0);
 const combined=await v("select id v from khpos_ops_academic_delivery_streams where term_id=$1 and class_label='JSS1-3'",[target]);
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[combined]),true);
 await q("update khpos_class_subject_catalog set available=false where campus_id=$1 and label='JSS3'",[sourceCampus]);
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[combined]),false);
 // Restore catalogue and simulate a mid-term permanent replacement, including genuine completed lesson history.
 await q("update khpos_class_subject_catalog set available=true where campus_id=$1 and label='JSS3'",[sourceCampus]);
 await db.exec("alter table public.khpos_ops_academic_delivery_streams add column archived_at timestamptz,add column removed_at timestamptz;alter table public.khpos_ops_academic_terms add column archived_at timestamptz,add column removed_at timestamptz;create table public.khpos_ops_class_sessions(id uuid primary key,organisation_id uuid,period_id uuid,stream_id uuid,teacher_user_id uuid,local_day date,checked_out_at timestamptz)");
 const replacementMigration=read("20261225010000_safe_timetable_teacher_replacement");
 // Exercise actual marker and replacement functions; other textual integration
 // hooks are checked against production definitions during release preflight.
 await db.exec(replacementMigration.slice(0,replacementMigration.indexOf("do $migration$")));
 const markerPatch=replacementMigration.slice(replacementMigration.indexOf(" src:=pg_get_functiondef('khpos_private.is_schedule_prepared"),replacementMigration.indexOf(" src:=pg_get_functiondef('public.khpos_ops_get_academic_delivery_server"));
 await db.exec("do $$ declare src text;revised text;begin "+markerPatch+" end $$");
 await db.exec(replacementMigration.slice(replacementMigration.indexOf("create or replace function public.khpos_ops_update_academic_stream_assignment_server")));
 await q("update khpos_ops_academic_terms set start_date=((now() at time zone 'Africa/Lagos')::date-10) where id=$1",[target]);
 const replaceStream=await v("select id v from khpos_ops_academic_delivery_streams where term_id=$1 and subject_label='Government'",[target]);
 const periodId=await v("select id v from khpos_ops_class_periods where stream_id=$1",[replaceStream]);
 const replacementUser=id(91),replacementRole=id(92),replacementAssignment=id(93);
 await q("insert into auth.users values($1)",[replacementUser]);await q("insert into organisation_memberships values($1,$2,'active','member')",[school,replacementUser]);
 await q("insert into khpos_ops_roles values($1,$2,'active','TEACHER')",[replacementRole,school]);
 await q("insert into khpos_ops_role_assignments values($1,$2,$3,'active',$4,null,(now() at time zone 'Africa/Lagos')::date,null)",[replacementAssignment,replacementUser,replacementRole,sourceCampus]);
 await q("insert into khpos_ops_staff values($1,$2,'active','Synthetic replacement')",[school,replacementUser]);
 const change=(actor,destination,stream=replaceStream)=>q("select public.khpos_ops_update_academic_stream_assignment_server($1,$2,$3,$4,'Unchanged weekly plan','Permanent teacher replacement')",[actor,school,stream,destination]);
 const oldPeriod=await v("select to_jsonb(p) v from khpos_ops_class_periods p where id=$1",[periodId]);
 await q("insert into khpos_ops_class_sessions values($1,$2,$3,$4,$5,(now() at time zone 'Africa/Lagos')::date-7,now()-interval '7 days')",[id(95),school,periodId,replaceStream,teacher]);
 const oldLesson=await v("select to_jsonb(p) v from khpos_ops_class_sessions p where id=$1",[id(95)]);
 await assert.rejects(change(otherGuardian,replacementAssignment),/does not permit/);
 await assert.rejects(change(guardian,expiredTeacher),/current teacher/);
 await assert.rejects(change(guardian,teacher2Assign),/overlapping weekly lesson/);
 await q("insert into khpos_ops_class_sessions values($1,$2,$3,$4,$5,(now() at time zone 'Africa/Lagos')::date,null)",[id(96),school,periodId,replaceStream,teacher]);
 await assert.rejects(change(guardian,replacementAssignment),/still open/);
 await q("update khpos_ops_class_sessions set checked_out_at=now() where id=$1",[id(96)]);
 // The original teacher has formally left; the marker is now invalid.
 await q("update khpos_ops_role_assignments set status='ended' where id=$1",[activeTeacher]);
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[replaceStream]),false);
 await db.exec("set role service_role");
 await change(guardian,replacementAssignment);
 await db.exec("reset role");
 assert.equal(await v("select khpos_private.is_schedule_prepared($1) v",[replaceStream]),true);
 assert.equal(await v("select teacher_assignment_id v from khpos_ops_academic_delivery_streams where id=$1",[replaceStream]),replacementAssignment);
 assert.deepEqual(await v("select to_jsonb(p) v from khpos_ops_class_periods p where id=$1",[periodId]),oldPeriod);
 assert.deepEqual(await v("select to_jsonb(p) v from khpos_ops_class_sessions p where id=$1",[id(95)]),oldLesson);
 assert.equal(await v("select count(*)::int v from khpos_private.prepared_term_streams where stream_id=$1 and teacher_replaced_by=$2 and teacher_assignment_id=$3",[replaceStream,guardian,replacementAssignment]),1);
 assert.equal(await v("select count(*)::int v from khpos_ops_academic_events where stream_id=$1 and event_type='delivery_stream_assignment_updated'",[replaceStream]),1);
 await db.exec("set role authenticated");await assert.rejects(get(),/permission denied/);await assert.rejects(change(guardian,replacementAssignment),/permission denied/);
 console.log("Teacher replacement: expired/ended/wrong campus and overlapping teacher rejected, open session blocked, mid-term replacement revalidates schedule, earlier lesson and period unchanged.");
 console.log("Complete timetable: future active term recovery, unique catalogue labels, combined classes, verified parallel groups, exact replay, no history or curriculum approval change, cross-campus denial.");
}finally{await db.close()}
