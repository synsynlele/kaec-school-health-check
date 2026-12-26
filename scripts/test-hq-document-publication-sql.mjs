import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db = new PGlite();
const q = (sql,args=[])=>db.query(sql,args).then(r=>r.rows);
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const owner=id(1),reviewer=id(2);
try {
  await db.exec("create schema auth;create role anon;create role authenticated;create role service_role;create table auth.users(id uuid primary key);");
  for(const filename of ["20261018100000_kaec_hq_corporate_foundation.sql","20261018113000_kaec_hq_operational_workflows.sql"]) await db.exec(fs.readFileSync("supabase/migrations/"+filename,"utf8"));
  await q("insert into auth.users values($1),($2)",[owner,reviewer]);
  await q("insert into public.kaec_hq_members(user_id,email,display_name,role,granted_by) values($1,'vision@test.invalid','Vision','vision_custodian',$1),($2,'steward@test.invalid','Steward','system_steward',$1)",[owner,reviewer]);
  const seed=[
    [10,"people","responsibility","[HQ-L01] Leadership Council Roles & Accountabilities","in_review",null],
    [11,"people","handover","[HQ-L03] Delegation, Backup & Founder-Dependence Reduction","in_review",null],
    [12,"governance","constitution","[HQ-G01] KAEC-NG Corporate Operating Charter","in_review",null],
    [13,"finance","budget","[HQ-F01] Budget, Spend Request & Approval Control","draft",null],
    [14,"finance","budget","Actual operating budget","in_review",2000],
    [15,"partnerships","supervision","[HQ-P03] Activate Two Existing Partner Schools First","draft",null],
    [16,"work","task","[HQ-W00] First Activation Checklist — Setup","draft",null],
    [17,"products","release","[HQ-R02] QA, Production Release & Incident Gate","draft",null],
    [18,"partnerships","agreement","[HQ-P02] KHP-OS Supervision & Management Agreement","draft",null],
  ];
  for(const [n,module,type,title,status,amount] of seed) await q("insert into public.kaec_hq_records(id,module,record_type,title,status,amount,owner_user_id,created_by,updated_by,description,evidence_note) values($1,$2,$3,$4,$5,$6,$7,$7,$7,'Original guidance text','Preserve evidence')",[id(n),module,type,title,status,amount,owner]);
  await db.exec(fs.readFileSync("supabase/migrations/20261226134500_kaec_hq_document_publication.sql","utf8"));
  const rows=await q("select id,workflow_kind,status,published_by,evidence_note from public.kaec_hq_records order by id");
  assert.deepEqual(rows.map(r=>r.workflow_kind),["governance","process","governance","governance","execution","execution","execution","process","governance"]);
  assert(rows.every(r=>r.published_by===null && r.evidence_note==="Preserve evidence"));
  assert.deepEqual(rows.map(r=>r.status),seed.map(r=>r[4]));
  assert.equal((await q("select count(*)::int n from public.kaec_hq_audit_events where action='library_classification_migration'"))[0].n,6);
  await assert.rejects(q("update public.kaec_hq_records set status='completed' where id=$1",[id(10)]));
  await assert.rejects(q("update public.kaec_hq_records set status='active' where id=$1",[id(10)]));
  await assert.rejects(q("update public.kaec_hq_records set workflow_kind='governance' where id=$1",[id(16)]));
  await assert.rejects(q("update public.kaec_hq_records set record_type='onboarding' where id=$1",[id(18)]));
  await assert.rejects(q("update public.kaec_hq_records set amount=10 where id=$1",[id(13)]));
  await q("update public.kaec_hq_records set status='active',published_by=$2,published_at=now(),publication_note='Internal guidance explicitly adopted',updated_by=$2 where id=$1",[id(10),owner]);
  await assert.rejects(q("update public.kaec_hq_records set title='Rewritten without revision' where id=$1",[id(10)]));
  await q("update public.kaec_hq_records set status='draft',published_by=null,published_at=null,publication_note='',review_note='Return for revised guidance' where id=$1",[id(10)]);
  const events=await q("select action, before_state, after_state from public.kaec_hq_audit_events where record_id=$1 order by created_at",[id(10)]);
  assert(events.some(e=>e.action==="publish_internal_guidance"&&e.after_state.published_by===owner));
  assert(events.some(e=>e.action==="reopen_guidance"&&e.before_state.description==="Original guidance text"));
  const grants=(await q("select has_table_privilege('authenticated','public.kaec_hq_records','UPDATE') client_write, has_table_privilege('service_role','public.kaec_hq_records','UPDATE') service_write"))[0];
  assert.deepEqual(grants,{client_write:false,service_write:true});
  console.log("HQ document migration: exact legacy classification, five-state separation, no inferred approvals, audit history, immutable workflow, published content protection and access boundaries passed.");
}finally{await db.close()}
