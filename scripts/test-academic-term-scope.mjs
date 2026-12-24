import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const read=(name)=>readFileSync('supabase/migrations/'+name+'.sql','utf8');
const base=read('20260924172154_khpos_ops_o12_academic_delivery'), lifecycle=read('20261014220000_khpos_academic_record_lifecycle'), draft=read('20261014191500_khpos_edit_academic_drafts'), assurance=read('20260924190921_khpos_ops_o15_academic_assurance');
function fn(s,name){
 const start=s.indexOf('create or replace function '+name+'(');
 assert.ok(start>=0,name);
 const body=s.slice(start);
 const delimiter=body.match(/as (\$\$|\$function\$)/i)[1];
 return body.slice(0,body.indexOf(delimiter+';',body.indexOf(delimiter)+delimiter.length)+delimiter.length+1);
}
const db=new PGlite();
const ids=Array.from({length:14},(_,i)=>'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const [school,a,b,guardianA,guardianB,inspector,expired,unit,owner,otherSchool,oneCampus,oneGuardian,oneInspector,teacher]=ids;
const q=(sql,args=[])=>db.query(sql,args);
const value=async(sql,args=[]) => (await q(sql,args)).rows[0].v;
const create=(actor,org,campus,code,start='2027-01-11',end='2027-04-01')=>value("select public.khpos_ops_create_academic_term_server($1,$2,$3,'2026/2027',$4,'Second Term',$5,$6) v",[actor,org,campus,code,start,end]);
const activate=(actor,org,term)=>q("select public.khpos_ops_academic_term_action_server($1,$2,$3,'activate','Synthetic readiness')",[actor,org,term]);
const prepare=(actor,org,term)=>value("select public.khpos_ops_create_academic_closeout_server($1,$2,$3,'curriculum','assessment','support','integrity',null,'lessons',null,null) v",[actor,org,term]);
const action=(actor,org,closeout,choice)=>q("select public.khpos_ops_academic_closeout_action_server($1,$2,$3,$4,'Reviewed independently')",[actor,org,closeout,choice]);
const edit=(actor,org,term,campus)=>q("select public.khpos_ops_manage_academic_term_server($1,$2,$3,'edit','Synthetic correction',$4)",[actor,org,term,JSON.stringify({campusId:campus,sessionLabel:'2026/2027',termCode:'TERM-2',termName:'Second Term',startDate:'2027-01-11',endDate:'2027-04-01'})]);
try {
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create schema khpos_private; grant usage on schema khpos_private to service_role;
 create table auth.users(id uuid primary key);
 create table public.organisations(id uuid primary key,status text,partner_status text,partner_entitlements text[]);
 create table public.organisation_memberships(organisation_id uuid,user_id uuid,status text,role text);
 create table public.khpos_ops_campuses(id uuid primary key,organisation_id uuid,status text);
 create table public.khpos_ops_roles(id uuid primary key,organisation_id uuid,status text,code text);
 create table public.khpos_ops_role_assignments(user_id uuid,role_id uuid,status text,campus_id uuid,unit_id uuid,start_date date,end_date date);
 create table public.khpos_ops_academic_events(organisation_id uuid,term_id uuid,actor_user_id uuid,event_type text,from_state text,to_state text,note text,metadata jsonb);
 create table public.khpos_ops_academic_delivery_streams(id uuid primary key default gen_random_uuid(),term_id uuid,status text,updated_at timestamptz,archived_at timestamptz,removed_at timestamptz);
 create table public.khpos_ops_academic_weekly_targets(stream_id uuid,state text,planned_start_date date,planned_end_date date);
 create table public.khpos_ops_assessment_cycles(term_id uuid,status text);
 create table public.khpos_ops_project_cycles(term_id uuid);
 create table public.khpos_ops_skill_offerings(term_id uuid);
 create table public.khpos_ops_learner_term_reviews(term_id uuid);
 create table public.khpos_ops_academic_debt(stream_id uuid,status text,severity text,linked_issue_id uuid);
 create table public.khpos_ops_academic_integrity_cases(term_id uuid,severity text,status text);
 create table public.khpos_ops_result_corrections(term_id uuid,status text);
 create table public.khpos_ops_learner_support_cases(term_id uuid,status text);
 create table public.khpos_finance_periods(term_id uuid);
 create table public.khpos_ops_academic_assurance_events(organisation_id uuid,term_id uuid,closeout_id uuid,actor_user_id uuid,event_type text,from_state text,to_state text,note text);
 `);
 await db.exec(base.slice(base.indexOf('create table if not exists public.khpos_ops_academic_terms'),base.indexOf('create table if not exists public.khpos_ops_academic_delivery_streams')));
 await db.exec(lifecycle.slice(lifecycle.indexOf('alter table public.khpos_ops_academic_terms'),lifecycle.indexOf('alter table public.khpos_ops_academic_delivery_streams')));
 await db.exec(lifecycle.slice(lifecycle.indexOf('create table if not exists public.khpos_ops_academic_record_audit'),lifecycle.indexOf('create or replace function khpos_private.ops_academic_manage_authority')));
 await db.exec(assurance.slice(assurance.indexOf('create table if not exists public.khpos_ops_academic_closeouts'),assurance.indexOf('create table if not exists public.khpos_ops_academic_assurance_events')));
 for(const n of ['ops_academic_has_membership','ops_academic_member_role','ops_academic_actor_has_role']) await db.exec(fn(base,'khpos_private.'+n));
 for(const n of ['ops_academic_can_plan','ops_academic_manage_authority']) await db.exec(fn(lifecycle,'khpos_private.'+n));
 for(const n of ['ops_assurance_actor_has_role','ops_assurance_can_manage','ops_assurance_is_school_guardian']) await db.exec(fn(assurance,'khpos_private.'+n));
 for(const n of ['khpos_ops_create_academic_term_server','khpos_ops_academic_term_action_server']) await db.exec(fn(base,'public.'+n));
 await db.exec(fn(lifecycle,'public.khpos_ops_manage_academic_term_server'));
 await db.exec(fn(draft,'public.khpos_ops_update_academic_draft_term_server'));
 for(const n of ['khpos_ops_create_academic_closeout_server','khpos_ops_update_academic_closeout_server','khpos_ops_academic_closeout_action_server']) await db.exec(fn(assurance,'public.'+n));
 for(const org of [school,otherSchool]) await q("insert into organisations values($1,'active','active',array['khpos_core'])",[org]);
 for(const [campus,org] of [[a,school],[b,school],[oneCampus,otherSchool]]) await q("insert into khpos_ops_campuses values($1,$2,'active')",[campus,org]);
 for(const [actor,org,campus,code,end,unitId,member] of [
 [guardianA,school,a,'SCHOOL_GUARDIAN',null,null,'member'],[guardianB,school,b,'SCHOOL_GUARDIAN',null,null,'member'],
 [inspector,school,a,'ACADEMIC_INSPECTOR',null,null,'member'],[expired,school,a,'SCHOOL_GUARDIAN','2025-12-31',null,'member'],
 [unit,school,a,'SCHOOL_GUARDIAN',null,a,'member'],[owner,school,null,'SCHOOL_CUSTODIAN',null,null,'executive'],
 [oneGuardian,otherSchool,oneCampus,'SCHOOL_GUARDIAN',null,null,'member'],[oneInspector,otherSchool,oneCampus,'ACADEMIC_INSPECTOR',null,null,'member'],
 [teacher,school,a,'TEACHER',null,null,'member']]) {
  await q('insert into auth.users values($1)',[actor]);await q("insert into organisation_memberships values($1,$2,'active',$3)",[org,actor,member]);
  await q("insert into khpos_ops_roles values($1,$2,'active',$3)",[actor,org,code]);await q("insert into khpos_ops_role_assignments values($1,$1,'active',$2,$3,'2025-01-01',$4)",[actor,campus,unitId,end]);
 }
 // Demonstrate historical vulnerability in the exact old function then cancel
 // synthetic offending drafts before testing the repaired logic.
 const legacyBad=await create(expired,school,b,'OLD-UNSAFE');
 await q("select public.khpos_ops_academic_term_action_server($1,$2,$3,'cancel','Synthetic fixture cleanup')",[expired,school,legacyBad]);
 const legacy=await create(oneGuardian,otherSchool,null,'TERM-1','2026-09-07','2026-12-18');
 await q("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'approved')",[legacy]); await activate(oneGuardian,otherSchool,legacy);
 await q("insert into khpos_finance_periods values($1)",[legacy]);
 await db.exec(read('20261224150000_academic_term_scope_guard'));
 await db.exec('set role service_role');
 for(const actor of [expired,unit,teacher]) await assert.rejects(create(actor,school,a,'DENIED'),/does not permit/);
 await assert.rejects(create(guardianA,school,b,'DENIED-CROSS'),/does not permit/);
 await assert.rejects(create(guardianA,school,null,'DENIED-ORG'),/does not permit/);
 await assert.rejects(create(oneGuardian,otherSchool,null,'DENIED-NEW-ORG'),/does not permit/);
 const permissions=await value('select public.khpos_ops_academic_term_permissions_server($1,$2) v',[guardianA,school]);
 assert.deepEqual(permissions,{campusIds:[a],organisationWide:false,legacyOrganisationWide:false});
 assert.equal((await value('select public.khpos_ops_academic_term_permissions_server($1,$2) v',[oneGuardian,otherSchool])).legacyOrganisationWide,true);
 const tA=await create(guardianA,school,a,'TERM-2'),tB=await create(guardianB,school,b,'TERM-2'),global=await create(owner,school,null,'TERM-2');
 await assert.rejects(edit(guardianA,school,tA,b),/does not permit/);
 await assert.rejects(edit(guardianA,school,tB,a),/does not permit/);
 await assert.rejects(activate(guardianA,school,tB),/does not permit/);
 await assert.rejects(q('select khpos_private.khpos_ops_create_academic_term_server($1,$2,$3,$4,$5,$6,$7,$8)',[expired,school,b,'2026/2027','BYPASS','Bypass','2027-01-11','2027-04-01']),/permission denied/);
 await db.exec('reset role');
 for(const id of [tA,tB,global]) await q("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'approved')",[id]);
 await db.exec('set role service_role');
 await activate(guardianA,school,tA);await activate(guardianB,school,tB);
 await assert.rejects(activate(owner,school,global),/still active/);
 const oneNext=await create(oneGuardian,otherSchool,oneCampus,'TERM-2');
 await db.exec('reset role');await q("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'approved')",[oneNext]);
 await db.exec('set role service_role');await assert.rejects(activate(oneGuardian,otherSchool,oneNext),/still active/);
 await assert.rejects(edit(oneGuardian,otherSchool,legacy,null),/linked finance/);
 const close=await prepare(oneInspector,otherSchool,legacy);
 await assert.rejects(action(oneInspector,otherSchool,close,'submit'),/governed assessment cycle/);
 await db.exec('reset role');await q("insert into khpos_ops_assessment_cycles values($1,'closed')",[legacy]);
 await db.exec('set role service_role');await action(oneInspector,otherSchool,close,'submit');
 await assert.rejects(action(guardianA,otherSchool,close,'approve'),/does not permit/);
 await assert.rejects(action(oneInspector,otherSchool,close,'approve'),/does not permit/);
 await action(oneGuardian,otherSchool,close,'approve');await action(oneGuardian,otherSchool,close,'close_term');
 await activate(oneGuardian,otherSchool,oneNext);await db.exec('reset role');
 assert.deepEqual((await q('select status from khpos_ops_academic_terms where id=$1',[legacy])).rows,[{status:'closed'}]);
 assert.equal((await q('select count(*)::int n from khpos_finance_periods where term_id=$1',[legacy])).rows[0].n,1);
 assert.equal((await q("select count(*)::int n from khpos_ops_academic_terms where organisation_id=$1 and status='active'",[school])).rows[0].n,2);
 await db.exec('set role authenticated');await assert.rejects(create(guardianA,school,a,'BYPASS'),/permission denied/);
 console.log('Academic term scope: actual historic expired/cross-campus vulnerability reproduced; new guard denies stale, unit, cross-campus and direct access; distinct campus terms allowed; org-wide overlap denied; existing single-campus org-wide closeout preserves finance and next term activation.');
}finally{await db.close()}
