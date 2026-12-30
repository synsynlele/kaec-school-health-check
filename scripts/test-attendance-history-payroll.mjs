import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
// Catalog-verified exact production versions and statements. Prevent drift or
// accidentally retaining the differently numbered PR migration alongside them.
const historical = [
 ["20261116072454_active_timetable_period_uniqueness.sql","f7b83115d6ab0eb93a8f1f849660bdf6669e8b6334c15bf1d0659910fd09a599"],
 ["20261203074209_waive_staff_acknowledgement_for_kns_policy_rollout.sql","11c37c58c5bd8d86a27745d8714bf0de07a0d0b02d24a06776a757dd28338086"],
 ["20261204072213_align_live_teacher_lateness_with_attendance_history.sql","8edc202d44709823eda6af69052e46f563a9cfebf40c634fad22a700b75ea1ca"],
];
const directory=new URL("../supabase/migrations/",import.meta.url);
const files=readdirSync(directory);
for (const [name, sha] of historical) {
 assert.deepEqual(files.filter(file=>file.endsWith(name.slice(14))),[name]);
 assert.equal(files.filter(file=>file.startsWith(name.slice(0,14))).length,1);
 assert.equal(createHash("sha256").update(readFileSync(new URL(name,directory))).digest("hex"),sha);
}
const db=new PGlite();
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [school,other,campus,foreignCampus,teacher,guardian,otherTeacher,staff,otherStaff,assignment,role,stream,term,period,period2,period3,oldPresence]=Array.from({length:17},(_,i)=>id(i+1));
const scalar=async(sql,args=[])=>(await db.query(sql,args)).rows[0].value;
const today=await scalar("select (now() at time zone 'Africa/Lagos')::date::text as value");
const yesterday=await scalar("select ((now() at time zone 'Africa/Lagos')::date-1)::text as value");
const earlier=await scalar("select ((now() at time zone 'Africa/Lagos')::date-2)::text as value");
await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema khpos_private;create schema cron;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create table auth.users(id uuid primary key);
 create table organisations(id uuid primary key,status text,partner_status text,partner_entitlements text[]);
 create table organisation_memberships(organisation_id uuid,user_id uuid,status text);
 create table khpos_ops_campuses(id uuid primary key,organisation_id uuid,status text);
 create table khpos_ops_staff(id uuid primary key,organisation_id uuid,campus_id uuid,user_id uuid,status text,display_name text,start_date date);
 create table khpos_teacher_attendance_policies(campus_id uuid primary key,workdays smallint[],reporting_time time,grace_minutes integer);
 create table khpos_teacher_attendance_overrides(campus_id uuid,staff_id uuid,workdays smallint[],reporting_time time);
 create table khpos_teacher_attendance_reviews(campus_id uuid,staff_id uuid,school_day date,outcome text);
 create table khpos_school_plan_entries(organisation_id uuid,campus_id uuid,kind text,published boolean,archived_at timestamptz,deleted_at timestamptz,start_day date,end_day date);
 create table khpos_ops_staff_availability_cases(organisation_id uuid,staff_id uuid,status text,case_type text,reason_category text,start_at timestamptz,end_at timestamptz,actual_return_at timestamptz,coverage_confirmed_at timestamptz);
 create table khpos_ops_role_assignments(id uuid primary key,user_id uuid,status text,start_date date,end_date date);
 create table khpos_ops_academic_terms(id uuid primary key,organisation_id uuid,status text,start_date date,end_date date);
 create table khpos_ops_academic_delivery_streams(id uuid primary key,organisation_id uuid,campus_id uuid,term_id uuid,teacher_assignment_id uuid,status text,subject_label text,class_label text);
 create table khpos_ops_class_periods(id uuid primary key,organisation_id uuid,stream_id uuid,weekday int,starts_at time,ends_at time,is_active boolean);
 create table khpos_ops_class_sessions(organisation_id uuid,period_id uuid,teacher_user_id uuid,local_day date,checked_out_at timestamptz,closed_by uuid);
 create table khpos_ops_staff_day_presence(id uuid primary key default gen_random_uuid(),organisation_id uuid,campus_id uuid,staff_id uuid,local_day date,checked_in_at timestamptz,checked_out_at timestamptz,closed_by uuid,close_reason text,unique(organisation_id,staff_id,local_day),check(checked_out_at is null or checked_out_at>=checked_in_at));
 create function khpos_private.learner_register_role(actor uuid,school uuid,campus uuid,roles text[]) returns boolean language sql as $$select school='${school}' and campus='${campus}' and ((actor='${teacher}' and 'TEACHER'=any(roles)) or (actor='${guardian}' and 'SCHOOL_GUARDIAN'=any(roles)))$$;
 create function khpos_private.finance_access(actor uuid,school uuid,campus uuid,custodian boolean) returns boolean language sql as $$select false$$;
 create function khpos_private.ops_academic_has_membership(actor uuid,school uuid) returns boolean language sql as $$select exists(select 1 from public.organisation_memberships m where m.user_id=actor and m.organisation_id=school and m.status='active')$$;
 insert into auth.users values ('${teacher}'),('${guardian}'),('${otherTeacher}');
 insert into organisations values ('${school}','active','active',array['khpos_core']),('${other}','active','active',array['khpos_core']);
 insert into organisation_memberships values ('${school}','${teacher}','active'),('${school}','${guardian}','active'),('${other}','${otherTeacher}','active');
 insert into khpos_ops_campuses values ('${campus}','${school}','active'),('${foreignCampus}','${other}','active');
 insert into khpos_ops_staff values ('${staff}','${school}','${campus}','${teacher}','active','Teacher A','2020-01-01'),('${otherStaff}','${other}','${foreignCampus}','${otherTeacher}','active','Other teacher','2020-01-01');
 insert into khpos_teacher_attendance_policies values ('${campus}',array[1,2,3,4,5,6,7]::smallint[],'07:40',0);
 insert into khpos_ops_role_assignments values ('${assignment}','${teacher}','active','2020-01-01',null);
 insert into khpos_ops_academic_terms values ('${term}','${school}','active','2020-01-01','2099-01-01');
 insert into khpos_ops_academic_delivery_streams values ('${stream}','${school}','${campus}','${term}','${assignment}','active','Mathematics','JSS 1');
 insert into khpos_ops_class_periods values ('${period}','${school}','${stream}',1,'08:00','09:30',true),('${period2}','${school}','${stream}',1,'10:00','11:30',true),('${period3}','${school}','${stream}',1,'12:00','13:00',true);
 insert into khpos_ops_staff_day_presence(id,organisation_id,campus_id,staff_id,local_day,checked_in_at) values ('${oldPresence}','${school}','${campus}','${staff}','${yesterday}','${yesterday}T07:41:05+01');
 `);
const migrate=name=>db.exec(readFileSync(new URL("../supabase/migrations/"+name+".sql",import.meta.url),"utf8"));
// The source-side historical migration must restore the exact production live
// cut-off behavior. The earlier live function is real, not a mock of the rule.
await db.exec("alter table khpos_ops_campuses add column name text default 'Campus';");
await migrate("20261125110000_teacher_attendance_escalation_time");
await migrate("20261203110000_teacher_attendance_history");
const live=async(actor=guardian,action="list")=>scalar("select public.khpos_teacher_attendance_server($1,$2,$3,$4) as value",[actor,school,action,JSON.stringify({campus})]);
const boundary=id(85);
await db.exec(`insert into khpos_ops_staff_day_presence(id,organisation_id,campus_id,staff_id,local_day,checked_in_at) values ('${boundary}','${school}','${campus}','${staff}','${today}','${today}T07:40:59+01')`);
assert.equal((await live())[0].teachers[0].status,"late");
await migrate("20261204072213_align_live_teacher_lateness_with_attendance_history");
assert.equal((await live())[0].teachers[0].status,"signed_in");
assert.equal((await live())[0].teachers[0].lateMinutes,null);
assert.deepEqual(await live(teacher,"self"),[]);
await db.exec(`update khpos_ops_staff_day_presence set checked_in_at='${today}T07:41:00+01' where id='${boundary}'`);
assert.equal((await live())[0].teachers[0].status,"late");
assert.equal((await live(teacher,"self"))[0].teachers[0].lateMinutes,1);
assert.deepEqual(await live(otherTeacher),[]);
await migrate("20261204072213_align_live_teacher_lateness_with_attendance_history");
assert.equal((await live())[0].teachers[0].status,"late");
await db.exec(`delete from khpos_ops_staff_day_presence where id='${boundary}'`);
console.log("Historic attendance cut-off replay: same minute on time, next minute late, self/Guardian consistent, cross-school denial.");

await db.exec(`
 insert into khpos_teacher_attendance_days(school_id,campus_id,staff_id,school_day,staff_name,expected,reporting_at,late_after) values
 ('${school}','${campus}','${staff}','${yesterday}','Teacher A',true,'${yesterday}T07:40+01','${yesterday}T07:40+01'),
 ('${school}','${campus}','${staff}','${earlier}','Teacher A',true,'${earlier}T07:40+01','${earlier}T07:40+01');
 insert into khpos_teacher_class_days(school_id,campus_id,staff_id,teacher_user_id,period_id,school_day,staff_name,subject,class_name,starts_at,ends_at) values
 ('${school}','${campus}','${staff}','${teacher}','${period}','${yesterday}','Teacher A','Mathematics','JSS 1','${yesterday}T08:00+01','${yesterday}T09:30+01'),
 ('${school}','${campus}','${staff}','${teacher}','${period2}','${yesterday}','Teacher A','Mathematics','JSS 1','${yesterday}T10:00+01','${yesterday}T11:30+01'),
 ('${school}','${campus}','${staff}','${teacher}','${period3}','${yesterday}','Teacher A','Mathematics','JSS 1','${yesterday}T12:00+01','${yesterday}T13:00+01');
 insert into khpos_ops_class_sessions values ('${school}','${period}','${teacher}','${yesterday}','${yesterday}T09:30+01',null);
 insert into khpos_ops_staff_availability_cases values ('${school}','${staff}','approved','planned_leave','personal','${yesterday}T12:00+01','${yesterday}T13:00+01',null,null);
 `);
const history=(actor=teacher,org=school,leadership=false)=>scalar("select public.khpos_teacher_attendance_history_server($1,$2,$3) as value",[actor,org,JSON.stringify({from:earlier,to:yesterday,leadership})]);
let row=(await history())[0];
assert.equal(row.present,1);assert.equal(row.late,1);assert.equal(row.unresolved,1);assert.equal(row.absent,0);
assert.equal(row.classesScheduled,2);assert.equal(row.classesCheckedIn,1);assert.equal(row.classesMissed,1);assert.equal(row.missedClasses[0].id,period2);
assert.equal((await history(guardian,school,true))[0].staff_id,staff);
await assert.rejects(history(teacher,school,true),/Leadership/);
await assert.rejects(history(otherTeacher,school),/membership/);
await db.exec(`insert into khpos_teacher_attendance_reviews values ('${campus}','${staff}','${earlier}','absent')`);
row=(await history())[0];assert.equal(row.absent,1);assert.equal(row.unresolved,0);
await migrate("20261203112000_school_checkout_gate");
const prior=(actor=teacher,org=school,input={})=>scalar("select public.khpos_previous_school_attendance_server($1,$2,$3) as value",[actor,org,JSON.stringify(input)]);
assert.equal((await prior())[0].id,oldPresence);
const arrive=()=>db.query("insert into khpos_ops_staff_day_presence(organisation_id,campus_id,staff_id,local_day,checked_in_at) values ($1,$2,$3,$4,$5)",[school,campus,staff,today,today+"T07:40+01"]);
await assert.rejects(arrive(),/Close your previous/);
await assert.rejects(prior(teacher,school,{presenceId:oldPresence,departureTime:"06:00",confirmed:true,reason:"Forgot to sign out yesterday."}),/actual departure/);
await assert.rejects(prior(guardian,school,{presenceId:oldPresence,departureTime:"16:00",confirmed:true,reason:"Not my attendance record."}),/active staff identity/);
assert.deepEqual(await prior(teacher,school,{presenceId:oldPresence,departureTime:"16:00",confirmed:true,reason:"Forgot to sign out yesterday."}),[]);
assert.equal(await scalar("select count(*)::int as value from khpos_school_checkout_corrections"),1);
await arrive();
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from khpos_teacher_attendance_days"),/permission denied/);
await assert.rejects(db.query("select * from khpos_school_checkout_corrections"),/permission denied/);
await db.exec("reset role");
// Regression: use the exact shared school calendar and term guards from the deployed migration.
await db.exec("alter table khpos_ops_academic_terms add column campus_id uuid;");
const sharedCalendar=readFileSync(new URL("../supabase/migrations/20261224210000_term_routine_calendar_guards.sql",import.meta.url),"utf8");
await db.exec(sharedCalendar.slice(0,sharedCalendar.indexOf("-- Do not dismiss human work")));
await migrate("20261230110000_teacher_attendance_calendar_guard");
const eligibility=(day,current,org=school,c=campus)=>scalar("select khpos_private.teacher_attendance_day_allowed($1,$2,$3,$4) as value",[org,c,day,current]);
assert.equal(await eligibility(today,true),true);
assert.equal(await eligibility(today,true,other,foreignCampus),true,"campus with no calendar/term keeps existing workdays");
await db.exec(`insert into khpos_school_plan_entries values ('${school}','${campus}','closure',true,null,null,'${earlier}','${today}')`);
assert.equal(await eligibility(today,true),false);
assert.equal(await eligibility(today,true,other,foreignCampus),true);
assert.equal((await live())[0].teachers[0].status,"signed_in","actual holiday arrival remains signed in");
assert.equal((await live())[0].teachers[0].lateMinutes,null);
assert.deepEqual(await live(guardian,"alerts"),[]);
row=(await history())[0];
assert.equal(row.absent,0);assert.equal(row.excused,1);assert.equal(row.present,1);assert.equal(row.late,0);
assert.equal(row.classesCheckedIn,1);assert.equal(row.classesMissed,0);
assert.equal(await scalar("select count(*)::int as value from khpos_teacher_attendance_reviews"),1,"original review retained for audit");
await db.exec(`delete from khpos_ops_staff_day_presence where local_day='${today}'`);
assert.equal((await live())[0].teachers[0].status,"off_duty");
await assert.rejects(scalar("select public.khpos_teacher_attendance_server($1,$2,'review',$3) as value",[guardian,school,JSON.stringify({campus,staff,day:today,outcome:"absent",reason:"test"})]),/school break or outside/);
await db.exec(`update khpos_school_plan_entries set published=false`);
assert.equal(await eligibility(today,true),true,"unpublished break must not suppress attendance");
await db.exec(`update khpos_school_plan_entries set published=true,archived_at=now()`);
assert.equal(await eligibility(today,true),true,"archived break does not suppress attendance");
await db.exec(`update khpos_school_plan_entries set archived_at=null,kind='event'`);
assert.equal(await eligibility(today,true),true,"ordinary event remains a workday");
await db.exec(`update khpos_school_plan_entries set kind='no_lessons'`);
assert.equal(await eligibility(today,true),true,"No regular lessons (staff working) is not a staff holiday");
row=(await history())[0];assert.equal(row.absent,1);assert.equal(row.late,1);assert.equal(row.classesMissed,0);
await db.exec(`update khpos_school_plan_entries set kind='event'`);
await db.exec(`update khpos_ops_academic_terms set status='closed',end_date='${yesterday}'`);
assert.equal(await eligibility(today,true),false,"closed term suppresses current attendance");
assert.equal(await eligibility(yesterday,false),true,"historical closed term date preserved");
row=(await history())[0];assert.equal(row.absent,1);assert.equal(row.late,1);assert.equal(row.classesMissed,1);
await db.exec(`insert into khpos_ops_academic_terms values ('${id(100)}','${school}','active',current_date+2,current_date+20,'${campus}')`);
assert.equal(await eligibility(today,true),false,"activated future term does not make holiday workday");
await db.exec(`update khpos_ops_academic_terms set start_date='${today}' where id='${id(100)}'`);
assert.equal(await eligibility(today,true),true,"attendance resumes automatically on new term start");
await db.exec(`update khpos_ops_academic_terms set end_date='${earlier}' where id='${term}'`);
assert.equal(await eligibility(yesterday,false),false,"historical gap between terms is excused");
row=(await history())[0];assert.equal(row.absent,1);assert.equal(row.present,1);assert.equal(row.late,0);assert.equal(row.classesMissed,0);
await db.exec(`update khpos_school_plan_entries set kind='closure',campus_id=null`);
assert.equal(await eligibility(today,true),false,"published school-wide closure applies to the campus");
await db.exec(`update khpos_school_plan_entries set deleted_at=now()`);
assert.equal(await eligibility(today,true),true,"deleted closure is ignored");
await db.exec(`update khpos_teacher_attendance_policies set workdays=array[]::smallint[] where campus_id='${campus}'`);
assert.equal((await live())[0].teachers[0].status,"off_duty","configured nonworking weekdays stay exempt");
assert.deepEqual(await live(otherTeacher),[]);
await assert.rejects(history(otherTeacher,school),/membership/);
console.log("Teacher calendar: published break, closed/future terms, historical attendance, actual arrival, review retention, alerts and campus scope passed.");
await db.close();
console.log("Attendance history, timetable-based missed check-ins, excused leave, role isolation, prior check-out gate and audited self correction passed.");
