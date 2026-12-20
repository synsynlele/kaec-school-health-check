import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const read = (name) => readFile(new URL("../supabase/migrations/" + name + ".sql", import.meta.url), "utf8");
const o1 = await read("20260924113822_khpos_ops_o1_institutional_structure");
const o4 = await read("20260924130809_khpos_ops_o4_issue_engine");
const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create table organisations(id uuid primary key, status text, partner_status text, partner_entitlements text[]);
    create table organisation_memberships(organisation_id uuid,user_id uuid,status text,role text);
    create table khpos_ops_processes(id uuid primary key);
    create table khpos_ops_work_items(id uuid primary key);
    create table khpos_ops_checklist_template_items(id uuid primary key);
  `);
  await db.exec(o1.slice(o1.indexOf("create table"),o1.indexOf("create or replace function public.khpos_ops_get_structure_server")));
  await db.exec(o4.slice(o4.indexOf("create table"),o4.indexOf("create or replace function khpos_private.ops_ensure_work_issue")));
  await db.exec(o4.slice(o4.indexOf("create or replace function public.khpos_ops_create_issue_server"),o4.indexOf("create or replace function public.khpos_ops_get_issues_server")));
  await db.exec(await read("20261220154500_ops_issue_prospective_campus"));
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
  const [org, otherOrg, actor, campus, sibling, foreign, role, resolver] = [1,2,3,4,5,6,7,8].map(id);
  await db.exec(`
    insert into auth.users values ('${actor}');
    insert into organisations values ('${org}','active','active',array['khpos_core']),('${otherOrg}','active','active',array['khpos_core']);
    insert into organisation_memberships values ('${org}','${actor}','active','staff');
    insert into khpos_ops_campuses(id,organisation_id,code,name) values
      ('${campus}','${org}','one','Campus One'),('${sibling}','${org}','two','Campus Two'),('${foreign}','${otherOrg}','one','Other Organisation');
    insert into khpos_ops_roles(id,organisation_id,code,title,role_level) values
      ('${resolver}','${org}','lead','Lead',1),('${role}','${org}','staff','Staff',2);
    update khpos_ops_roles set reports_to_role_id='${resolver}' where id='${role}';
    insert into khpos_ops_role_assignments(role_id,user_id,campus_id) values ('${role}','${actor}','${campus}');
  `);
  const create = (c) => db.query("select khpos_ops_create_campus_issue_server($1,$2,$3,'Test title','Dummy description','other','P1') as id",[actor,org,c]);
  await db.exec("set role authenticated");
  await assert.rejects(create(campus), /permission denied/);
  await db.exec("reset role; set role service_role");
  await assert.rejects(create(foreign), /active campus/);
  await assert.rejects(create(sibling), /current assignment/);
  assert.deepEqual((await db.query("select count(*)::int n from khpos_ops_issues")).rows,[{n:0}]);
  assert.deepEqual((await db.query("select count(*)::int n from khpos_ops_issue_events")).rows,[{n:0}]);
  assert.deepEqual((await db.query("select count(*)::int n from khpos_ops_issue_escalations")).rows,[{n:0}]);
  const { id: issue } = (await create(campus)).rows[0];
  assert.equal((await db.query("select campus_id from khpos_ops_issues where id=$1",[issue])).rows[0].campus_id,campus);
  const events = (await db.query("select event_type,metadata from khpos_ops_issue_events where issue_id=$1 order by event_type",[issue])).rows;
  assert.deepEqual(events.map(e=>e.event_type),["campus_scope_recorded","escalated","reported"]);
  assert.deepEqual(events[0].metadata,{campusId:campus,source:"validated_issue_owner_assignment"});
  assert.deepEqual(events[1].metadata,{automatic:true,targetRoleId:resolver});
  await db.exec("reset role; update khpos_ops_role_assignments set start_date=current_date+2; set role service_role;");
  await assert.rejects(create(campus),/current assignment/);
  assert.deepEqual((await db.query("select count(*)::int n from khpos_ops_issues")).rows,[{n:1}]);
  console.log("Campus ownership, legacy escalation, rollback and browser-role denial passed.");
} finally { await db.close(); }
