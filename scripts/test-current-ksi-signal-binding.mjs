import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const [orgA,orgB,idA,idB]=Array.from({length:4},(_,i)=>'30000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const db=new PGlite();
try {
  await db.exec('create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create table public.organisations(id uuid primary key);');
  const baseline=await readFile(new URL('../supabase/migrations/20260814194219_stage7_ksi_integration.sql',import.meta.url),'utf8');
  await db.exec(baseline.split('create or replace function')[0].replace('create extension if not exists pgcrypto;',''));
  await db.exec(await readFile(new URL('../supabase/migrations/20261220133000_current_ksi_signal_binding.sql',import.meta.url),'utf8'));
  const now=(await db.query('select now()::text as current')).rows[0].current;
  const stale=(await db.query("select (now()-interval '16 days')::text as old")).rows[0].old;
  await db.query('insert into public.organisations values ($1),($2)',[orgA,orgB]);
  await db.query("insert into public.khpos_integrations(id,organisation_id,provider,status,external_tenant_id,last_source_generated_at) values ($1,$2,'ksi','active','workspace-a',$5),($3,$4,'ksi','active','workspace-b',$5)",[idA,orgA,idB,orgB,now]);
  const seed=(integration,org,ws,at,count,linked,windowEnd=at)=>db.query(`
    insert into public.khpos_ksi_signal_snapshots(integration_id,organisation_id,external_workspace_id,source_generated_at,window_start,window_end,
      lesson_count,validated_lesson_count,fidelity_check_count,fidelity_pass_count,assessment_count,validated_assessment_count,
      assessment_from_lesson_count,diagnosis_count,final_diagnosis_count,confirmed_intervention_count,linked_next_lesson_count)
    values ($1,$2,$3,$4,$7::timestamptz-interval '90 days',$7,0,0,0,0,$5,1,$6,0,0,0,0)
  `,[integration,org,ws,at,count,linked,windowEnd]);
  await seed(idA,orgA,'workspace-a',now,4,3);
  await seed(idB,orgB,'workspace-b',now,9,7);
  const select=(org,ws,at=now)=>db.query('select assessment_from_lesson_count,assessment_count from public.khpos_current_ksi_signal_server($1,$2,$3)',[org,ws,at]).then((r)=>r.rows);
  await db.exec('set role service_role');
  assert.deepEqual(await select(orgA,'workspace-a'),[{assessment_from_lesson_count:3,assessment_count:4}]);
  assert.deepEqual(await select(orgB,'workspace-b'),[{assessment_from_lesson_count:7,assessment_count:9}]);
  assert.deepEqual(await select(orgB,'workspace-a'),[]);
  await db.exec('reset role');
  await db.query("update public.khpos_integrations set external_tenant_id='replacement',last_source_generated_at=null where id=$1",[idA]);
  await db.exec('set role service_role');
  assert.deepEqual(await select(orgA,'workspace-a'),[]);
  assert.deepEqual(await select(orgA,'replacement'),[]);
  await db.exec('reset role');
  await seed(idA,orgA,'replacement',stale,4,2);
  await db.query("update public.khpos_integrations set last_source_generated_at=$2 where id=$1",[idA,stale]);
  await db.exec('set role service_role');
  assert.deepEqual(await select(orgA,'replacement',stale),[]);
  await db.exec('reset role');
  await db.query("update public.khpos_integrations set status='revoked' where id=$1",[idB]);
  await db.exec('set role service_role');
  assert.deepEqual(await select(orgB,'workspace-b'),[]);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(select(orgA,'replacement'),/permission denied/i);
  console.log('Passed: exact school and current binding, re-pairing, staleness, revocation and private RPC access.');
} finally { await db.close(); }
