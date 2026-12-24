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
const ids=Array.from({length:15},(_,i)=>'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const [school,a,b,guardianA,guardianB,inspector,expired,unit,owner,otherSchool,oneCampus,oneGuardian,oneInspector,teacher,peerGuardian]=ids;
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
 create table public.khpos_ops_assessment_cycles(id uuid primary key default gen_random_uuid(),organisation_id uuid,term_id uuid,campus_id uuid,status text,cycle_type text,starts_on date,ends_on date);
 create table public.khpos_ops_class_sessions(organisation_id uuid,stream_id uuid,checked_out_at timestamptz);
 create table public.khpos_assessment_slots(id uuid primary key default gen_random_uuid(),organisation_id uuid,stream_id uuid,title text default 'Synthetic paper',starts_at timestamptz default now(),ends_at timestamptz default now()+interval '1 hour',cancelled_at timestamptz,checked_in_at timestamptz,checked_out_at timestamptz);
 create table public.khpos_school_plan_entries(id uuid primary key default gen_random_uuid(),organisation_id uuid,assessment_id uuid,kind text default 'invigilation',invigilator_checked_in_at timestamptz,invigilator_checked_out_at timestamptz);
 create table public.khpos_ops_exam_readiness_items(cycle_id uuid,mandatory boolean,status text,category text);
 create table public.khpos_ops_assessment_packages(cycle_id uuid,moderation_state text);

 create table public.khpos_ops_project_cycles(term_id uuid);
 create table public.khpos_ops_skill_offerings(term_id uuid);
 create table public.khpos_ops_learner_term_reviews(term_id uuid);
 create table public.khpos_ops_academic_debt(stream_id uuid,status text,severity text,linked_issue_id uuid);
 create table public.khpos_ops_academic_integrity_cases(term_id uuid,cycle_id uuid,severity text,status text);
 create table public.khpos_ops_result_corrections(term_id uuid,cycle_id uuid,status text);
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
 [oneGuardian,otherSchool,oneCampus,'SCHOOL_GUARDIAN',null,null,'member'],[oneInspector,otherSchool,oneCampus,'ACADEMIC_INSPECTOR',null,null,'member'],[peerGuardian,school,a,'SCHOOL_GUARDIAN',null,null,'member'],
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
 await db.exec('reset role');await q("insert into khpos_ops_assessment_cycles(term_id,status) values($1,'closed')",[legacy]);
 await db.exec('set role service_role');await action(oneInspector,otherSchool,close,'submit');
 await assert.rejects(action(guardianA,otherSchool,close,'approve'),/does not permit/);
 await assert.rejects(action(oneInspector,otherSchool,close,'approve'),/does not permit/);
 await action(oneGuardian,otherSchool,close,'approve');await action(oneGuardian,otherSchool,close,'close_term');
 await activate(oneGuardian,otherSchool,oneNext);await db.exec('reset role');
 assert.deepEqual((await q('select status from khpos_ops_academic_terms where id=$1',[legacy])).rows,[{status:'closed'}]);
 assert.equal((await q('select count(*)::int n from khpos_finance_periods where term_id=$1',[legacy])).rows[0].n,1);
 assert.equal((await q("select count(*)::int n from khpos_ops_academic_terms where organisation_id=$1 and status='active'",[school])).rows[0].n,2);

 // New operational closure: separate from academic assurance. Only exact
 // Guardian after term end, with no open class session. Keep finance/cycles.
 for(const n of ['khpos_ops_create_assessment_cycle_server','khpos_ops_assessment_cycle_action_server','khpos_ops_create_assessment_package_server']) await db.exec(fn(assurance,'public.'+n));
 await db.exec(read('20261224220000_assessment_closeout_simplify'));
 const end=(actor,org,term,note='Confirmed school finished; independent academic review pending',ack=false)=>q('select public.khpos_ops_end_school_term_server($1,$2,$3,$4,$5)',[actor,org,term,note,ack]);
 const status=(actor,org)=>value('select public.khpos_ops_term_closeout_status_server($1,$2) v',[actor,org]);
 // tA and tB active, dates deliberately future relative to original test; use
 // explicit past dates for tA, preserve linked records.
 const stream=await value("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'active') returning id v",[tA]);
 const preparedDraft=await value("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'draft') returning id v",[tA]);
 await q("insert into khpos_finance_periods values($1)",[tA]);
 await q("insert into khpos_ops_assessment_cycles(term_id,status) values($1,'in_progress'),($1,'planned')",[tA]);
 await q("update khpos_ops_academic_terms set start_date=current_date-50,end_date=current_date-1 where id=$1",[tA]);
 await q("update khpos_ops_academic_terms set start_date=current_date,end_date=current_date+30 where id=$1",[tB]);
 await q("insert into khpos_ops_class_sessions values($1,$2,null)",[school,stream]);
 await db.exec('set role service_role');
 await assert.rejects(end(expired,school,tA),/does not permit/);
 await assert.rejects(end(guardianB,school,tA),/does not permit/);
 await assert.rejects(end(inspector,school,tA),/does not permit/);
 await assert.rejects(end(guardianB,school,tB),/scheduled final day/);
 await assert.rejects(end(guardianA,school,tA),/unfinished class sessions/);
 assert.equal((await status(guardianA,school)).find(x=>x.termId===tA).openClassSessions,1);
 assert.equal((await status(guardianB,school)).some(x=>x.termId===tA),false);
 await db.exec('reset role');await q("update khpos_ops_class_sessions set checked_out_at=now() where stream_id=$1",[stream]);
 const exam=await value("insert into khpos_assessment_slots(organisation_id,stream_id,checked_in_at) values($1,$2,now()) returning id v",[school,stream]);
 await q("insert into khpos_school_plan_entries(organisation_id,assessment_id,invigilator_checked_in_at,invigilator_checked_out_at) values($1,$2,now(),null)",[school,exam]);
 await db.exec('set role service_role');await assert.rejects(end(guardianA,school,tA),/unfinished examination/);
 assert.equal((await status(guardianA,school)).find(x=>x.termId===tA).openExamSessions,1);
 await db.exec('reset role');await q("update khpos_assessment_slots set checked_out_at=now() where id=$1",[exam]);
 await db.exec('set role service_role');await assert.rejects(end(guardianA,school,tA),/unfinished examination/);
 await db.exec('reset role');await q("update khpos_school_plan_entries set invigilator_checked_out_at=now() where assessment_id=$1",[exam]);await q("update khpos_assessment_slots set ends_at=now()-interval '2 hours' where id=$1",[exam]);
 // Future scheduled papers cannot be stranded, even if not started.
 const future=await value("insert into khpos_assessment_slots(organisation_id,stream_id) values($1,$2) returning id v",[school,stream]);
 await db.exec('set role service_role');await assert.rejects(end(guardianA,school,tA),/unfinished examination/);
 await db.exec('reset role');await q("update khpos_assessment_slots set cancelled_at=now() where id=$1",[future]);
 // Reproduce both historical shapes, including actual Igando independent invigilation
 // with neither paper check-in nor checkout recorded.
 const stalePaperA=await value("insert into khpos_assessment_slots(organisation_id,stream_id,title,ends_at) values($1,$2,'Maths CBT',now()-interval '10 days') returning id v",[school,stream]);
 const stalePaperB=await value("insert into khpos_assessment_slots(organisation_id,stream_id,title,ends_at,checked_in_at,checked_out_at) values($1,$2,'Maths CBT 2',now()-interval '9 days',now()-interval '9 days 1 hour',now()-interval '9 days') returning id v",[school,stream]);
 const staleA=await value("insert into khpos_school_plan_entries(organisation_id,assessment_id,invigilator_checked_in_at) values($1,$2,now()-interval '10 days 1 hour') returning id v",[school,stalePaperA]);
 const staleB=await value("insert into khpos_school_plan_entries(organisation_id,assessment_id,invigilator_checked_in_at) values($1,$2,now()-interval '9 days 1 hour') returning id v",[school,stalePaperB]);
 await db.exec('set role service_role');
 const pre=(await status(guardianA,school)).find(x=>x.termId===tA);
 assert.equal(pre.openExamSessions,0);assert.equal(pre.historicalInvigilation.length,2);
 await assert.rejects(end(guardianA,school,tA),/Acknowledge/);
 await assert.rejects(end(guardianA,school,tA,'',true),/Confirm/);
 await end(guardianA,school,tA,undefined,true);await end(guardianA,school,tA);

 const result=(await status(guardianA,school)).find(x=>x.termId===tA);
 assert.equal(result.academicReviewPending,true);assert.equal(result.openCycles,2);assert.equal(result.canEnd,false);
 const pending=await prepare(guardianA,school,tA);
 await assert.rejects(action(guardianA,school,pending,'submit'),/historical missing invigilation/);
 const review=(actor,duty,note='Checked with staff; actual checkout time cannot be verified')=>q('select public.khpos_ops_review_historical_invigilation_server($1,$2,$3,$4,$5)',[actor,school,tA,duty,note]);
 await assert.rejects(review(guardianB,staleA),/does not permit/);
 await assert.rejects(review(expired,staleA),/does not permit/);
 await assert.rejects(review(guardianA,staleA,''),/Document why/);
 await review(guardianA,staleA);await review(guardianA,staleA);
 await assert.rejects(action(guardianA,school,pending,'submit'),/historical missing invigilation/);
 await review(guardianA,staleB);
 assert.ok((await status(guardianA,school)).find(x=>x.termId===tA).historicalInvigilation.every(h=>h.reviewedAt));
 await assert.rejects(action(guardianA,school,pending,'submit'),/Close or cancel every/);
 await db.exec('reset role');
 assert.equal((await q("select count(*)::int n from khpos_ops_academic_assurance_events where term_id=$1 and event_type='school_term_operations_ended'",[tA])).rows[0].n,1);
 assert.equal((await q("select count(*)::int n from khpos_private.historical_invigilation_reviews where term_id=$1",[tA])).rows[0].n,2);
 await assert.rejects(q("insert into khpos_assessment_slots(organisation_id,stream_id) values($1,$2)",[school,stream]),/school term has ended/);
 assert.deepEqual((await q("select invigilator_checked_out_at from khpos_school_plan_entries where id in ($1,$2)",[staleA,staleB])).rows,[{invigilator_checked_out_at:null},{invigilator_checked_out_at:null}]);
 assert.deepEqual((await q("select checked_in_at,checked_out_at from khpos_assessment_slots where id=$1",[stalePaperA])).rows,[{checked_in_at:null,checked_out_at:null}]);
 assert.deepEqual((await q("select status from khpos_ops_assessment_cycles where term_id=$1 order by status",[tA])).rows,[{status:'in_progress'},{status:'planned'}]);
 assert.equal((await q("select status from khpos_ops_academic_delivery_streams where id=$1",[stream])).rows[0].status,'closed');
 assert.equal((await q("select status from khpos_ops_academic_delivery_streams where id=$1",[preparedDraft])).rows[0].status,'draft');
 assert.equal((await q("select count(*)::int n from khpos_finance_periods where term_id=$1",[tA])).rows[0].n,1);
 // Represent separately completed/cancelled real governance work in the fixture.
 await q("update khpos_ops_assessment_cycles set status=case when status='planned' then 'cancelled' else 'closed' end where term_id=$1",[tA]);
 await db.exec('set role service_role');
 const nextA=await create(guardianA,school,a,'TERM-3');
 await db.exec('reset role');await q("insert into khpos_ops_academic_delivery_streams(term_id,status) values($1,'approved')",[nextA]);
 await db.exec('set role service_role');await activate(guardianA,school,nextA);
 await action(guardianA,school,pending,'submit');
 await assert.rejects(action(guardianA,school,pending,'approve'),/independent/);
 await assert.rejects(action(guardianB,school,pending,'approve'),/does not permit/);
 await action(peerGuardian,school,pending,'approve');await action(peerGuardian,school,pending,'close_term');
 assert.equal((await status(guardianA,school)).find(x=>x.termId===tA).academicReviewPending,false);
 await db.exec('reset role');
 assert.equal((await q('select status from khpos_ops_academic_closeouts where id=$1',[pending])).rows[0].status,'closed');
 assert.equal((await q('select status from khpos_ops_academic_terms where id=$1',[nextA])).rows[0].status,'active');
 await db.exec('set role authenticated');await assert.rejects(end(guardianA,school,tA),/permission denied/);
 console.log('Operational term end: scoped Guardian only after past term end; open sessions blocked, retries safe, cycles/finance preserved, next term activates; historical assurance retains independent review.');

 await db.exec('set role authenticated');await assert.rejects(create(guardianA,school,a,'BYPASS'),/permission denied/);
 console.log('Academic term scope: actual historic expired/cross-campus vulnerability reproduced; new guard denies stale, unit, cross-campus and direct access; distinct campus terms allowed; org-wide overlap denied; existing single-campus org-wide closeout preserves finance and next term activation.');
}finally{await db.close()}
