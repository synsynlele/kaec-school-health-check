import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const [school,campus,workspace,guardian,custodian,teacher,remote,source] =
  Array.from({length:8},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema khpos_private;
    create table public.khpos_ops_campuses(id uuid,organisation_id uuid,status text);
    create table public.khpos_ops_roles(id uuid,organisation_id uuid,code text,status text);
    create table public.khpos_ops_role_assignments(user_id uuid,role_id uuid,campus_id uuid,status text,start_date date,end_date date);
    create table public.test_members(user_id uuid,school uuid);
    create table public.test_pair(school uuid,workspace uuid);
    create function khpos_private.ops_hpd_has_membership(uuid,uuid) returns boolean language sql stable as
      'select exists(select 1 from public.test_members where user_id=$1 and school=$2)';
    create function public.khpos_family_pair_server(uuid,uuid) returns boolean language sql stable as
      'select exists(select 1 from public.test_pair x where x.school=$1 and x.workspace=$2)';
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261220130200_parent_feedback_receiver.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261220130300_parent_feedback_sync_controls.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261220130400_parent_feedback_inbox_replies.sql',import.meta.url),'utf8'));
  const controls=async (actor)=>(await db.query('select public.khpos_parent_feedback_controls($1,$2) as result',[actor,school])).rows[0].result;
  await db.query("insert into public.khpos_ops_campuses values ($1,$2,'active'),($3,$2,'active')",[campus,school,remote]);
  await db.query('insert into public.test_pair values ($1,$2)',[school,workspace]);
  await db.query("insert into public.test_members values ($1,$4),($2,$4),($3,$4)",[guardian,custodian,teacher,school]);
  for (const [actor,code,assigned] of [[guardian,'SCHOOL_GUARDIAN',campus],[custodian,'VISION_CUSTODIAN',null],[teacher,'TEACHER',campus]]) {
    await db.query("insert into public.khpos_ops_roles values ($1,$2,$3,'active')",[actor,school,code]);
    await db.query("insert into public.khpos_ops_role_assignments values ($1,$1,$2,'active',current_date,null)",[actor,assigned]);
  }
  const scope=(actor,at=campus)=>db.query('select public.khpos_parent_feedback_scope($1,$2,$3)',[actor,school,at]);
  const data=[{id:source,category:'suggestion',body:'Synthetic suggestion',createdAt:'2026-12-20T11:00:00Z'}];
  const receive=async (actor,rows=data)=>(await db.query('select public.khpos_parent_feedback_receive($1,$2,$3,$4,$5) as receipt',[actor,school,campus,workspace,JSON.stringify(rows)])).rows[0].receipt;
  await db.exec('set role service_role');
  await assert.rejects(scope(guardian),/not available/i);
  await db.exec('reset role');
  await db.query('insert into khpos_private.parent_feedback_pair values ($1,$2,$3,true)',[school,campus,workspace]);
  await db.exec('set role service_role');
  await scope(custodian);
  assert.deepEqual(await controls(teacher),[]);
  assert.deepEqual(await controls(custodian),[{campus,receipt:null}]);
  await assert.rejects(scope(guardian,remote),/not available/i);
  await assert.rejects(scope(teacher),/not available/i);
  assert.deepEqual(await receive(guardian),{ids:[source],inserted:1});
  await db.query('select public.khpos_parent_feedback_record_sync($1,$2,$3,$4,1,1,false)',[guardian,school,campus,workspace]);
  const [last] = await controls(custodian);
  assert.equal(last.receipt.inserted,1);
  assert.equal(last.receipt.acknowledged,false);
  assert.equal(last.receipt.mine,false);
  assert.deepEqual(await controls(teacher),[]);
  const inbox=async (actor)=>(await db.query('select public.khpos_parent_feedback_inbox($1,$2,$3) as result',[actor,school,campus])).rows[0].result;
  const prepare=async (actor,body)=>(await db.query('select public.khpos_parent_feedback_prepare_reply($1,$2,$3,$4,$5) as result',[actor,school,campus,source,body])).rows[0].result;
  await assert.rejects(inbox(teacher),/not available/i);
  await assert.rejects(prepare(teacher,'Not authorised'),/not available/i);
  assert.equal((await inbox(guardian))[0].reply,null);
  const saved=await prepare(guardian,'Thank you, we have reviewed this.');
  assert.equal(saved.deliveredAt,null);
  assert.deepEqual(await prepare(guardian,saved.body),saved);
  await assert.rejects(prepare(guardian,'A different reply'),/different reply/i);
  await db.query('select public.khpos_parent_feedback_finish_reply($1,$2,$3,$4,$5)',[guardian,school,campus,workspace,source]);
  assert.ok((await inbox(custodian))[0].deliveredAt);
  await db.exec("reset role; update khpos_private.parent_feedback_inbox set case_status='assigned'; set role service_role");
  assert.deepEqual(await receive(guardian),{ids:[source],inserted:0});
  await assert.rejects(receive(guardian,[{...data[0],body:'Changed text must not overwrite'}]),/conflicts/i);
  await db.exec('reset role');
  assert.equal((await db.query('select case_status from khpos_private.parent_feedback_inbox')).rows[0].case_status,'assigned');
  await db.query("update public.khpos_ops_role_assignments set status='ended' where user_id=$1",[guardian]);
  await db.exec('set role service_role');
  await assert.rejects(receive(guardian),/not available/i);
  assert.deepEqual(await controls(guardian),[]);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(scope(custodian),/permission denied/i);
  console.log('Passed: default-off, campus/role/revocation checks, idempotent retries, case-state preservation and protected sync receipts.');
} finally { await db.close(); }
