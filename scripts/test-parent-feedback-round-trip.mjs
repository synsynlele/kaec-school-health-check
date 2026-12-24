import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const ksiRoot=process.argv[2];
if (!ksiRoot) throw new Error('Pass the path to the KSI draft checkout.');
const [school,campus,workspace,guardian,parent,other,nonce,parentSession,otherSession,staleSession]=Array.from({length:10},(_,i)=>'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const ksi=new PGlite(), khp=new PGlite();
const result=async (db,sql,args=[])=>(await db.query(sql,args)).rows[0].value;
try {
  await ksi.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema private; create schema auth;
    grant usage on schema private to authenticated;
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''test.actor'',true),'''')::uuid';
    create function auth.jwt() returns jsonb language sql stable as
      'select jsonb_build_object(''session_id'',current_setting(''test.session'',true))';
    create table auth.sessions(id uuid,user_id uuid,created_at timestamptz);
    create table public.workspaces(id uuid primary key, workspace_type text, access_status text);
    create table public.students(id uuid, workspace_id uuid, active boolean, display_name text);
    create table private.learning_parent_accounts(id uuid primary key, workspace_id uuid, activated_at timestamptz, revoked_at timestamptz, expires_at timestamptz);
    create table private.family_directory(id uuid, workspace_id uuid, account_id uuid, active boolean);
    create table private.family_khpos_links(workspace_id uuid, school_id uuid, parent_id uuid, khpos_parent_id uuid);
    create table private.learning_parent_links(parent_id uuid, learner_id uuid);
    create table private.khpos_imported_learners(student_id uuid, workspace_id uuid, school_id uuid, khpos_learner_id uuid);
  `);
  await khp.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema khpos_private;
    create table public.khpos_ops_campuses(id uuid,organisation_id uuid,status text);
    create table public.khpos_ops_roles(id uuid,organisation_id uuid,code text,status text);
    create table public.khpos_ops_role_assignments(user_id uuid,role_id uuid,campus_id uuid,status text,start_date date,end_date date,unit_id uuid);
    create table public.test_members(user_id uuid,school uuid);
    create table public.test_pair(school uuid,workspace uuid);
    create table public.khpos_integrations(organisation_id uuid, provider text,status text);
    create function khpos_private.ops_hpd_has_membership(uuid,uuid) returns boolean language sql stable as
      'select exists(select 1 from public.test_members where user_id=$1 and school=$2)';
    create function public.khpos_family_pair_server(uuid,uuid) returns boolean language sql stable as
      'select exists(select 1 from public.test_pair x where x.school=$1 and x.workspace=$2)';
  `);
  for(const file of ['20261128050000_parent_fee_links','20261129190200_parent_registry_context','20261220130000_parent_feedback_intake','20261220130100_parent_feedback_bridge_source','20261220130400_parent_feedback_replies','20261224122612_verified_parent_portal_sessions']){
    await ksi.exec(await readFile(resolve(ksiRoot,'supabase/migrations',file+'.sql'),'utf8'));
  }
  for(const file of ['20261220130200_parent_feedback_receiver','20261220130300_parent_feedback_sync_controls','20261220130400_parent_feedback_inbox_replies']){
    await khp.exec(await readFile(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  }
  await ksi.query("insert into public.workspaces values ($1,'school','active')",[workspace]);
  await ksi.query("insert into private.learning_parent_accounts(id,workspace_id,activated_at,revoked_at) values ($2,$1,now()-interval '1 minute',null),($3,$1,now()-interval '1 minute',null)",[workspace,parent,other]);
  await ksi.exec('insert into private.family_directory select id,workspace_id,id,true from private.learning_parent_accounts');
  await ksi.query("insert into auth.sessions values ($1,$4,now()),($2,$5,now()),($3,$4,now()-interval '2 minutes')",[parentSession,otherSession,staleSession,parent,other]);
  await ksi.query("insert into private.parent_feedback_pilot values ($1,true,'Synthetic safeguarding contact','Synthetic independent alternate',now())",[workspace]);
  await ksi.query("insert into private.parent_feedback_bridge_pair values ($1,$2,$3,true)",[workspace,school,campus]);
  await khp.query("insert into public.khpos_ops_campuses values ($1,$2,'active')",[campus,school]);
  await khp.query('insert into public.test_pair values ($1,$2)',[school,workspace]);
  await khp.query("insert into public.khpos_integrations values ($1,'ksi','active')",[school]);
  await khp.query('insert into khpos_private.parent_feedback_pair values ($1,$2,$3,true)',[school,campus,workspace]);
  await khp.query('insert into public.test_members values ($1,$2)',[guardian,school]);
  await khp.query("insert into public.khpos_ops_roles values ($1,$2,'SCHOOL_GUARDIAN','active')",[guardian,school]);
  await khp.query("insert into public.khpos_ops_role_assignments values ($1,$1,$2,'active',current_date,null,null)",[guardian,campus]);
  await ksi.exec('set role authenticated');
  await ksi.query("select set_config('test.actor',$1,false)",[parent]);
  await ksi.query("select set_config('test.session',$1,false)",[staleSession]);
  assert.deepEqual(await result(ksi,'select public.get_my_parent_feedback() as value'),{available:false});
  assert.deepEqual(await result(ksi,"select public.submit_my_parent_feedback($1,'suggestion','Synthetic stale attempt must fail.') as value",[nonce]),{status:"not_available"});
  await ksi.query("select set_config('test.session',$1,false)",[parentSession]);
  const entry=await result(ksi,"select public.submit_my_parent_feedback($1,'suggestion','Synthetic two-app submission.') as value",[nonce]);
  assert.equal(entry.status,'received');
  await ksi.exec('reset role; set role service_role');
  await khp.exec('set role service_role');
  const rows=await result(ksi,'select public.parent_feedback_bridge_export($1,$2,$3) as value',[workspace,school,campus]);
  assert.equal(rows[0].id,entry.id);
  const transfer=()=>result(khp,'select public.khpos_parent_feedback_receive_recorded($1,$2,$3,$4,$5) as value',[guardian,school,campus,workspace,JSON.stringify(rows)]);
  const saved=await transfer();
  assert.equal(saved.inserted,1);
  assert.equal(saved.acknowledged,false);
  // Simulate losing the receiver's HTTP response after its database commit.
  const pending=()=>result(khp,'select public.khpos_parent_feedback_pending_sync($1,$2,$3,$4) as value',[guardian,school,campus,workspace]);
  assert.deepEqual(await pending(),saved);
  assert.deepEqual(await transfer(),saved);
  assert.equal(await result(ksi,'select public.parent_feedback_bridge_acknowledge($1,$2,$3,$4) as value',[workspace,school,campus,saved.ids]),1);
  // Simulate losing the acknowledgement HTTP response too: before pulling new
  // work, the same stored receipt is recovered and KSI acknowledges idempotently.
  assert.deepEqual(await pending(),saved);
  assert.equal(await result(ksi,'select public.parent_feedback_bridge_acknowledge($1,$2,$3,$4) as value',[workspace,school,campus,saved.ids]),0);
  await khp.query('select public.khpos_parent_feedback_finish_sync($1,$2,$3,$4,$5)',[guardian,school,campus,workspace,saved.receiptId]);
  assert.equal(await pending(),null);
  assert.deepEqual(await result(ksi,'select public.parent_feedback_bridge_export($1,$2,$3) as value',[workspace,school,campus]),[]);
  await khp.exec('reset role');
  assert.equal((await khp.query('select count(*)::int as n from khpos_private.parent_feedback_inbox')).rows[0].n,1);
  assert.equal((await khp.query('select count(*)::int as n from khpos_private.parent_feedback_sync_receipt')).rows[0].n,1);
  await khp.exec('set role service_role');
  const reply=await result(khp,'select public.khpos_parent_feedback_prepare_reply($1,$2,$3,$4,$5) as value',[guardian,school,campus,entry.id,'Synthetic school response.']);
  assert.equal(reply.deliveredAt,null);
  const delivery=await result(ksi,'select public.parent_feedback_bridge_reply($1,$2,$3,$4,$5) as value',[reply.workspace,school,campus,entry.id,reply.body]);
  assert.ok(delivery.sentAt);
  assert.deepEqual(await result(ksi,'select public.parent_feedback_bridge_reply($1,$2,$3,$4,$5) as value',[reply.workspace,school,campus,entry.id,reply.body]),delivery);
  await assert.rejects(result(ksi,'select public.parent_feedback_bridge_reply($1,$2,$3,$4,$5) as value',[reply.workspace,school,campus,entry.id,'A different reply must not be delivered.']),/reply has already been recorded/i);
  await khp.query('select public.khpos_parent_feedback_finish_reply($1,$2,$3,$4,$5)',[guardian,school,campus,workspace,entry.id]);
  const inbox=await result(khp,'select public.khpos_parent_feedback_inbox($1,$2,$3) as value',[guardian,school,campus]);
  assert.ok(inbox[0].deliveredAt);
  await ksi.exec('reset role; set role authenticated');
  const original=await result(ksi,'select public.get_my_parent_feedback() as value');
  assert.equal(original.items[0].reply,reply.body);
  await ksi.query("select set_config('test.actor',$1,false)",[other]);
  await ksi.query("select set_config('test.session',$1,false)",[otherSession]);
  assert.deepEqual((await result(ksi,'select public.get_my_parent_feedback() as value')).items,[]);
  console.log('Passed: both isolated DBs, durable import + lost local/remote acknowledgement replays, same reply replay and original-parent-only visibility.');
} finally { await Promise.all([ksi.close(),khp.close()]); }
