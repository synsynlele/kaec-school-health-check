import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db=new PGlite();
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,"0")}`;
const school=id(1),other=id(2),campus=id(3),wrongCampus=id(4),unit=id(5);
const teacher=id(10),inspector=id(11),guardian=id(12),custodian=id(13),outsider=id(14),peer=id(15),wrongScope=id(16);
const tRole=id(20),iRole=id(21),gRole=id(22),cRole=id(23),oRole=id(24),pRole=id(25);
const tAs=id(30),iAs=id(31),gAs=id(32),cAs=id(33),oAs=id(34),pAs=id(35),wAs=id(36);
const decision=id(40),copyDecision=id(41),restricted=id(42),unused=id(50),used=id(51),existingReport=id(52);
await db.exec(`
 create schema auth; create schema khpos_private;
 create role anon; create role authenticated; create role service_role;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
 create table public.organisations(id uuid primary key);
 create table public.organisation_memberships(organisation_id uuid,user_id uuid,status text);
 create table public.khpos_ops_roles(id uuid primary key,organisation_id uuid,code text,title text,status text,role_level integer,reports_to_role_id uuid);
 create table public.khpos_ops_role_assignments(id uuid primary key,user_id uuid,role_id uuid,status text,campus_id uuid,unit_id uuid);
 create table public.khpos_report_types(id uuid primary key,school_id uuid,campus_id uuid,unit_id uuid,status text,version integer,updated_at timestamptz);
 create table public.khpos_reports(id uuid primary key,type_id uuid references public.khpos_report_types(id));
 create table public.khpos_report_events(id uuid primary key default gen_random_uuid(),school_id uuid,type_id uuid references public.khpos_report_types(id),actor_id uuid,action text,snapshot jsonb,note text);
 create table public.khpos_ops_decisions(id uuid primary key,organisation_id uuid,campus_id uuid,unit_id uuid,sensitivity text,title text,context text,recommendation text,status text,requested_by uuid,requester_assignment_id uuid,authority_role_id uuid,created_at timestamptz default now());
 create table public.khpos_ops_decision_events(id uuid primary key default gen_random_uuid(),organisation_id uuid,decision_id uuid,actor_user_id uuid,event_type text,from_status text,to_status text,metadata jsonb);
 create function khpos_private.ops_hpd_has_membership(p_actor uuid,p_school uuid) returns boolean language sql stable as $f$
 select exists(select 1 from public.organisation_memberships where user_id=p_actor and organisation_id=p_school and status='active');
 $f$;
 create function khpos_private.report_assignment_active(p_id uuid,p_school uuid) returns boolean language sql stable as $f$
 select exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where a.id=p_id and a.status='active' and r.status='active' and r.organisation_id=p_school and khpos_private.ops_hpd_has_membership(a.user_id,p_school));
 $f$;
 create function khpos_private.announcements_publish_scope(p_actor uuid,p_school uuid,p_campus uuid,p_unit uuid) returns boolean language sql stable as $f$
 select khpos_private.ops_hpd_has_membership(p_actor,p_school) and exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where a.user_id=p_actor and r.organisation_id=p_school and r.role_level<=2 and (a.campus_id is null or a.campus_id=p_campus) and (a.unit_id is null or a.unit_id=p_unit));
 $f$;
 create function khpos_private.ops_role_is_ancestor(p_school uuid,p_descendant uuid,p_ancestor uuid) returns boolean language sql stable as $f$
 with recursive chain as (select id,reports_to_role_id,0 as depth from public.khpos_ops_roles where id=p_descendant and organisation_id=p_school and status='active' union all select r.id,r.reports_to_role_id,c.depth+1 from public.khpos_ops_roles r join chain c on r.id=c.reports_to_role_id where r.organisation_id=p_school and r.status='active' and c.depth<20)
 select exists(select 1 from chain where id=p_ancestor and depth>0);
 $f$;
`);
const migration=fs.readFileSync("supabase/migrations/20261130170000_report_delete_decision_collaboration.sql","utf8");
await db.exec(migration);
const q=async(sql,args=[])=> (await db.query(sql,args)).rows;
const one=async(sql,args=[])=> (await q(sql,args))[0];
await q("insert into public.organisations values($1),($2)",[school,other]);
for(const [user,org] of [[teacher,school],[inspector,school],[guardian,school],[custodian,school],[peer,school],[wrongScope,school],[outsider,other]]) {
 await q("insert into auth.users(id,email) values($1,$2)",[user,user+"@example.test"]);
 await q("insert into public.organisation_memberships values($1,$2,'active')",[org,user]);
}
for(const [role,org,code,level,parent] of [[cRole,school,"SCHOOL_CUSTODIAN",1,null],[gRole,school,"SCHOOL_GUARDIAN",2,cRole],[iRole,school,"ACADEMIC_INSPECTOR",3,gRole],[tRole,school,"TEACHER",5,iRole],[pRole,school,"SKILL_INSPECTOR",3,gRole],[oRole,other,"SCHOOL_GUARDIAN",2,null]]) await q("insert into public.khpos_ops_roles values($1,$2,$3,$3,'active',$4,$5)",[role,org,code,level,parent]);
for(const [assignment,user,role,c,u] of [[tAs,teacher,tRole,campus,unit],[iAs,inspector,iRole,campus,unit],[gAs,guardian,gRole,campus,null],[cAs,custodian,cRole,null,null],[oAs,outsider,oRole,null,null],[pAs,peer,pRole,campus,null],[wAs,wrongScope,gRole,wrongCampus,null]]) await q("insert into public.khpos_ops_role_assignments values($1,$2,$3,'active',$4,$5)",[assignment,user,role,c,u]);
for(const [d,sensitivity] of [[decision,"standard"],[copyDecision,"standard"],[restricted,"restricted"]]) await q("insert into public.khpos_ops_decisions(id,organisation_id,campus_id,unit_id,sensitivity,title,context,recommendation,status,requested_by,requester_assignment_id,authority_role_id) values($1,$2,$3,$4,$5,'Test approval','Original context','Original recommendation','submitted',$6,$7,$8)",[d,school,campus,unit,sensitivity,teacher,tAs,iRole]);
const collaboration=async(actor,org=school)=>(await one("select public.khpos_decision_collaboration_server($1,$2) value",[actor,org])).value;
const share=async(actor,d,action,input,org=school)=>(await one("select public.khpos_decision_share_action_server($1,$2,$3,$4,$5::jsonb) value",[actor,org,d,action,JSON.stringify(input)])).value;
const action=(actor,d,kind,recipient)=>share(actor,d,kind,{recipientAssignmentId:recipient,note:"Please review this decision"});
assert.equal((await collaboration(inspector)).options[decision].find(o=>o.assignmentId===gAs).canConsult,true);
assert.equal((await collaboration(inspector)).options[decision].find(o=>o.assignmentId===pAs).canConsult,false);
assert.ok(!(await collaboration(inspector)).options[decision].some(o=>o.assignmentId===wAs||o.assignmentId===oAs));
assert.equal((await collaboration(inspector)).options[restricted],undefined);
await assert.rejects(()=>action(teacher,decision,"copy",gAs),/cannot share/);
await assert.rejects(()=>action(inspector,restricted,"copy",gAs),/not found/);
await assert.rejects(()=>action(inspector,decision,"consult",pAs),/higher role/);
await assert.rejects(()=>action(inspector,decision,"consult",wAs),/covering this decision/);
await assert.rejects(()=>action(inspector,decision,"copy",oAs),/covering this decision/);
const consult=await action(inspector,decision,"consult",gAs);
assert.equal((await collaboration(guardian)).shares[0].isRecipient,true);
assert.equal((await collaboration(guardian)).shares[0].context,"Original context");
assert.equal((await collaboration(teacher)).shares.length,0);
assert.equal((await collaboration(peer)).shares.length,0);
assert.equal((await collaboration(outsider,other)).shares.length,0);
await assert.rejects(()=>collaboration(outsider),/membership/);
await assert.rejects(()=>q("update public.khpos_ops_decisions set status='approved' where id=$1",[decision]),/Senior guidance is pending/);
await assert.rejects(()=>share(peer,decision,"respond",{shareId:consult,note:"Not allowed",guidance:"endorse"}),/not available/);
await assert.rejects(()=>share(guardian,decision,"respond",{shareId:consult,note:"Missing recommendation"}),/Choose your recommendation/);
await share(guardian,decision,"respond",{shareId:consult,note:"Proceed with the original plan",guidance:"endorse"});
const response=(await collaboration(inspector)).shares.find(s=>s.id===consult);
assert.equal(response.guidance,"endorse");assert.equal(response.needsSenderReview,true);
await share(inspector,decision,"seen",{shareId:consult});
assert.equal((await collaboration(inspector)).shares.find(s=>s.id===consult).needsSenderReview,false);
await q("update public.khpos_ops_decisions set status='approved' where id=$1",[decision]);
const copy=await action(inspector,copyDecision,"copy",pAs);
await q("update public.khpos_ops_decisions set status='approved' where id=$1",[copyDecision]);
await assert.rejects(()=>share(peer,copyDecision,"respond",{shareId:copy,note:"Not authorised",guidance:"endorse"}),/not available/);
await share(peer,copyDecision,"acknowledge",{shareId:copy});
assert.equal((await collaboration(peer)).shares[0].status,"acknowledged");
await q("update public.khpos_ops_role_assignments set status='inactive' where id=$1",[pAs]);
assert.equal((await collaboration(peer)).shares.length,0);
for(const type of [unused,used]) {
 await q("insert into public.khpos_report_types(id,school_id,campus_id,unit_id,status,version) values($1,$2,$3,$4,'active',1)",[type,school,campus,unit]);
 await q("insert into public.khpos_report_events(school_id,type_id,action,snapshot) values($1,$2,'type_save',$3::jsonb)",[school,type,JSON.stringify({id:type})]);
}
await q("insert into public.khpos_reports values($1,$2)",[existingReport,used]);
const remove=(actor,type,version=1)=>q("select public.khpos_report_delete_type_server($1,$2,$3,$4,'Remove test schedule')",[actor,school,type,version]);
await assert.rejects(()=>remove(teacher,unused),/management authority/);
await assert.rejects(()=>remove(guardian,unused,2),/changed/);
await remove(guardian,unused);assert.equal((await q("select id from public.khpos_report_types where id=$1",[unused])).length,0);
assert.equal((await one("select count(*)::int count from public.khpos_report_events where snapshot->>'id'=$1",[unused])).count,2);
await remove(guardian,used);
assert.equal((await one("select status from public.khpos_report_types where id=$1",[used])).status,"archived");
assert.equal((await q("select id from public.khpos_reports where id=$1",[existingReport])).length,1);
await assert.rejects(()=>q("update public.khpos_report_types set status='active' where id=$1",[used]),/cannot be edited/);
for(const signature of ["public.khpos_decision_collaboration_server(uuid,uuid)","public.khpos_decision_share_action_server(uuid,uuid,uuid,text,jsonb)","public.khpos_report_delete_type_server(uuid,uuid,uuid,integer,text)"]){
 assert.equal((await one("select has_function_privilege('authenticated',$1,'EXECUTE') allowed",[signature])).allowed,false);
 assert.equal((await one("select has_function_privilege('service_role',$1,'EXECUTE') allowed",[signature])).allowed,true);
}
assert.equal((await one("select relrowsecurity enabled from pg_class where oid='public.khpos_ops_decision_shares'::regclass")).enabled,true);
assert.equal((await one("select has_table_privilege('authenticated','public.khpos_ops_decision_shares','SELECT') allowed")).allowed,false);
await db.close();
console.log("Decision collaboration and report deletion: exact migration executed in isolated PostgreSQL; scope, hierarchy, recipient access, pending approval lock, read-only copies, and history preservation passed.");
