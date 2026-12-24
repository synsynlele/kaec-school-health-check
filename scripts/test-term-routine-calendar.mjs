import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const read=n=>readFileSync("supabase/migrations/"+n+".sql","utf8");
const db=new PGlite(),q=(s,a=[])=>db.query(s,a);
const scalar=async(s,a=[]) => (await q(s,a)).rows[0].v;
const id=n=>"30000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [school,campus,campusB,actor,other,role,otherRole,assignment,otherAssignment,oldTerm,newTerm,oldStream,newStream,readiness,review,manual,schoolwide,staffRule,oldPending,evidencePending,done,otherSchool]=Array.from({length:22},(_,i)=>id(i+1));
const today=await scalar("select (now() at time zone 'Africa/Lagos')::date::text v");
const day=await scalar("select extract(isodow from (now() at time zone 'Africa/Lagos')::date)::int v");
const dayOffset=async(n)=>scalar("select ((now() at time zone 'Africa/Lagos')::date+$1::int)::text v",[n]);
const yesterday=await dayOffset(-1),previous=await dayOffset(-4),tomorrow=await dayOffset(1),future=await dayOffset(30);
const nowFunc="select public.khpos_ops_materialize_due_work_server($1,$2) v";
const materialize=()=>scalar(nowFunc,[actor,school]);
const count=async(rule,status="pending")=>scalar("select count(*)::int v from public.khpos_ops_work_items where recurring_rule_id=$1 and status=$2",[rule,status]);
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;create schema auth;create schema khpos_private;
 create table public.organisations(id uuid primary key,status text,partner_status text,partner_entitlements text[]);
 create table public.organisation_memberships(organisation_id uuid,user_id uuid,status text,role text);
 create table public.khpos_ops_campuses(id uuid primary key,organisation_id uuid,status text);
 create table public.khpos_ops_roles(id uuid primary key,organisation_id uuid,status text);
 create table public.khpos_ops_role_assignments(id uuid primary key,user_id uuid,role_id uuid,campus_id uuid,unit_id uuid,status text,start_date date,end_date date);
 create table public.khpos_ops_recurring_rules(id uuid primary key,organisation_id uuid,owner_role_id uuid,campus_id uuid,unit_id uuid,status text,cadence text,timezone text,start_date date,end_date date,weekdays int[],weekday int,day_of_month int,calendar_day_mode text,code text,due_time time,process_id uuid,checklist_template_id uuid,title text,description text,priority text,evidence_required boolean,verification_required boolean);
 create table public.khpos_ops_work_items(id uuid primary key default gen_random_uuid(),organisation_id uuid,campus_id uuid,unit_id uuid,process_id uuid,recurring_rule_id uuid,owner_assignment_id uuid,checklist_template_id uuid,occurrence_key text,title text,description text,status text,priority text,due_at timestamptz,evidence_required boolean,verification_required boolean,created_by uuid,updated_at timestamptz default now(),started_at timestamptz,completed_at timestamptz,submitted_for_verification_at timestamptz,verified_by uuid,verified_at timestamptz,source_decision_id uuid,source_trigger_event_id uuid,blocked_reason text);
 create unique index work_recur_unique on public.khpos_ops_work_items(recurring_rule_id,owner_assignment_id,occurrence_key) where recurring_rule_id is not null and occurrence_key is not null;
 create table public.khpos_ops_work_records(work_item_id uuid);
 create table public.khpos_ops_checklist_responses(work_item_id uuid);
 create table public.khpos_ops_evidence(work_item_id uuid);
 create table public.khpos_ops_issues(source_work_item_id uuid);
 create table public.khpos_meeting_actions(work_item_id uuid);
 create table public.khpos_ops_trigger_events(work_item_id uuid);
 create table public.khpos_ops_hqls_fidelity_observations(coaching_work_id uuid);
 create table public.khpos_ops_academic_terms(id uuid primary key,organisation_id uuid,campus_id uuid,status text,start_date date,end_date date);
 create table public.khpos_ops_academic_delivery_streams(id uuid primary key,organisation_id uuid,campus_id uuid,term_id uuid,teacher_assignment_id uuid,status text);
 create table public.khpos_ops_class_periods(id uuid primary key default gen_random_uuid(),organisation_id uuid,stream_id uuid,weekday int,is_active boolean);
 create table public.khpos_school_plan_entries(organisation_id uuid,campus_id uuid,kind text,published boolean,start_day date,end_day date,archived_at timestamptz,deleted_at timestamptz);
 create table public.khpos_assessment_slots(organisation_id uuid,stream_id uuid,kind text,cancelled_at timestamptz,starts_at timestamptz);
 create table khpos_private.prepared_fixture(stream_id uuid);
 create function khpos_private.is_schedule_prepared(uuid) returns boolean language sql as $$select exists(select 1 from khpos_private.prepared_fixture where stream_id=$1)$$;
 create function khpos_private.school_plan_blocks(p_org uuid,p_campus uuid,p_day date,p_lessons boolean) returns boolean language sql stable as $$select exists(select 1 from public.khpos_school_plan_entries e where e.organisation_id=p_org and e.published and p_day between e.start_day and e.end_day and (e.campus_id is null or e.campus_id=p_campus) and (e.kind='closure' or (p_lessons and e.kind='no_lessons')))$$;
 `);
 await db.exec(read("20261119103000_learning_readiness_only_teaching_days"));
 await db.exec(read("20261207100000_skip_learning_readiness_on_exam_days"));
 // Install exact predecessor hook used by the simple term setup release.
 const simple=read("20261224200000_simple_term_setup");
 const pred=simple.slice(simple.indexOf("do $migration$")).match(/ original:=pg_get_functiondef[\s\S]*?execute changed;/g).find(x=>/public\.khpos_ops_materialize_due_work_server/.test(x));
 assert.ok(pred);
 await db.exec("do $migration$ declare original text; changed text; begin\n"+pred+"\nend $migration$;");
 for(const org of [school,otherSchool])await q("insert into organisations values($1,'active','active',array['khpos_core'])",[org]);
 await q("insert into organisation_memberships values($1,$2,'active','member')",[school,actor]);
 await q("insert into organisation_memberships values($1,$2,'active','member')",[otherSchool,other]);
 for(const c of [campus,campusB])await q("insert into khpos_ops_campuses values($1,$2,'active')",[c,school]);
 await q("insert into khpos_ops_roles values($1,$2,'active'),($3,$4,'active')",[role,school,otherRole,otherSchool]);
 await q("insert into khpos_ops_role_assignments values($1,$2,$3,$4,null,'active','2020-01-01',null),($5,$6,$7,null,null,'active','2020-01-01',null)",[assignment,actor,role,campus,otherAssignment,other,otherRole]);
 await q("insert into khpos_ops_academic_terms values($1,$2,$3,'active',$4,$5),($6,$2,$3,'draft',$7,$8)",[oldTerm,school,campus,previous,yesterday,newTerm,tomorrow,future]);
 await q("insert into khpos_ops_academic_delivery_streams values($1,$2,$3,$4,$5,'active'),($6,$2,$3,$7,$5,'draft')",[oldStream,school,campus,oldTerm,assignment,newStream,newTerm]);
 await q("insert into khpos_ops_class_periods(organisation_id,stream_id,weekday,is_active) values($1,$2,$3,true)",[school,oldStream,day]);
 const insertRule=async(rule,code,mode,cadence="daily",c=campus)=>q("insert into khpos_ops_recurring_rules values($1,$2,$3,$4,null,'active',$5,'Africa/Lagos','2020-01-01',null,array[1,2,3,4,5,6,7],$6,$7,$8,$9,'12:00',null,null,$9,'Synthetic','normal',false,false)",[rule,school,role,c,cadence,day,Number(today.slice(-2)),mode,code]);
 await insertRule(readiness,"RCR-ACD-004-TEACHER","teaching");
 await insertRule(review,"RCR-ACD-009-AI","scheduled","weekly");
 await insertRule(manual,"ADMIN-EXPLICIT","scheduled");
 await insertRule(staffRule,"CUSTOM-STAFF","staff");
 // Reproduce original defect: past-date active term still generates readiness.
 const prior=await materialize();assert.equal(prior,4);assert.equal(await count(readiness),1);assert.equal(await count(review),1);
 // One historical legitimate item and one evidence-bearing invalid pending item.
 const insertWork=(wid,rule,date,status="pending",assign=assignment)=>q("insert into khpos_ops_work_items(id,organisation_id,campus_id,recurring_rule_id,owner_assignment_id,occurrence_key,status,due_at,title) values($1,$2,$3,$4,$5,'D:'||$6::text,$7,($6::date+'12:00'::time) at time zone 'Africa/Lagos','Synthetic')",[wid,school,campus,rule,assign,date,status]);
 await insertWork(oldPending,readiness,yesterday);
 // An unrelated protected pending item uses a separate daily term routine.
 await insertRule(schoolwide,"RCR-HPD-004-SI","scheduled","daily");
 await insertWork(evidencePending,schoolwide,today);
 await q("insert into khpos_ops_evidence values($1)",[evidencePending]);
 await insertRule(id(31),"RCR-IPA-008-VC","scheduled");
 await insertWork(done,id(31),today,"completed");
 await db.exec(read("20261224210000_term_routine_calendar_guards"));
 assert.equal(await materialize(),0);
 assert.equal(await count(readiness,"cancelled"),1);
 assert.equal(await count(readiness),1,"Legitimate historical term task must remain pending");
 assert.equal(await count(review,"cancelled"),1);
 assert.equal(await count(schoolwide),1,"Evidence-bearing pending item preserved");
 assert.equal(await count(id(31),"completed"),1);
 assert.equal(await count(manual),1,"Explicit administrative scheduled task remains");
 assert.equal(await count(staffRule),1,"Custom staff process remains governed by own mode");
 await db.exec("set role authenticated");await assert.rejects(q("select khpos_private.excuse_invalid_term_routines($1,null,$2)",[school,today]),/permission denied/);await db.exec("reset role");
 // Simulate actual new term activation, not an automatically changed real term.
 await q("update khpos_ops_academic_terms set status='closed' where id=$1",[oldTerm]);
 await q("update khpos_ops_academic_terms set start_date=$2,status='active' where id=$1",[newTerm,today]);
 await q("delete from khpos_ops_work_items where recurring_rule_id=$1 and status='cancelled'",[readiness]);
 // Old term stream must not create work even when a new term exists.
 assert.equal((await materialize())>=0,true);assert.equal(await count(readiness),1);
 await q("insert into khpos_private.prepared_fixture values($1)",[newStream]);
 await q("insert into khpos_ops_class_periods(organisation_id,stream_id,weekday,is_active) values($1,$2,$3,true)",[school,newStream,day]);
 // A current prepared timetable is valid inside term unless on a break or exam.
 await q("insert into khpos_school_plan_entries values($1,$2,'no_lessons',true,$3,$3,null,null)",[school,campus,today]);
 await materialize();assert.equal(await count(readiness),1);
 assert.equal(await scalar("select khpos_private.term_routine_day_allowed($1,$2,$3,true) v",[school,campus,today]),false);
 // Archived and deleted holidays no longer block today's lessons.
 await q("update khpos_school_plan_entries set archived_at=now() where organisation_id=$1",[school]);
 await q("insert into khpos_school_plan_entries values($1,$2,'closure',true,$3,$3,null,now())",[school,campus,today]);
 await q("insert into khpos_assessment_slots values($1,$2,'exam',null,($3::date+'09:00'::time) at time zone 'Africa/Lagos')",[school,newStream,today]);
 await materialize();assert.equal(await count(readiness),1);
 await q("update khpos_assessment_slots set cancelled_at=now() where organisation_id=$1",[school]);
 await materialize();assert.equal(await count(readiness),2,"Prepared stream creates readiness only in effective term on a teaching day");
 await materialize();assert.equal(await count(readiness),2,"Exact occurrence not duplicated");
 assert.equal(await scalar("select khpos_private.term_routine_day_allowed($1,$2,$3,true) v",[school,campusB,today]),false,"Campus B cannot use campus A term");
 assert.equal(await scalar("select khpos_private.term_routine_day_allowed($1,null,$2,true) v",[school,today]),true,"School-wide routine sees an open campus");
 // User records already created are preserved if the calendar changes.
 await q("insert into khpos_ops_checklist_responses select id from khpos_ops_work_items where recurring_rule_id=$1 and (due_at at time zone 'Africa/Lagos')::date=$2",[readiness,today]);
 await q("insert into khpos_school_plan_entries values($1,$2,'closure',true,$3,$3,null,null)",[school,campus,today]);
 await materialize();assert.equal(await count(readiness),2,"Human checklist response prevents cancellation");
 await q("update khpos_ops_role_assignments set end_date=$2 where id=$1",[assignment,yesterday]);
 await q("delete from khpos_ops_work_items where recurring_rule_id=$1",[manual]);
 await materialize();assert.equal(await count(manual),0,"Expired appointment does not create a routine");
 console.log("Term calendar: reproduced out-of-term readiness, excused unstarted false daily/weekly tasks, preserved valid history and evidence, verified active/date/campus, term start, midterm/holiday, archived closure, exam exclusion, prepared timetable, manual administration, no duplicates and revoked access.");
}finally{await db.close();}
