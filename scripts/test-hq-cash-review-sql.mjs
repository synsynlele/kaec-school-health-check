import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite();
try{
 await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);");
 const author="00000000-0000-4000-8000-000000000001",reviewer="00000000-0000-4000-8000-000000000002";
 await db.query("insert into auth.users values ($1),($2)",[author,reviewer]);
 await db.exec(fs.readFileSync("supabase/migrations/20261225123000_kaec_hq_cash_reviews.sql","utf8"));
 const {rows:[row]}=await db.query("insert into public.kaec_hq_cash_reviews(as_of,input,created_by) values ('2026-12-25',$1,$2) returning id",[JSON.stringify({asOf:"2026-12-25"}),author]);
 const review="update public.kaec_hq_cash_reviews set status='verified',reviewed_by=$1,reviewed_at=now(),review_note='Evidence confirmed' where id=$2";
 await assert.rejects(db.query(review,[author,row.id]));
 await assert.rejects(db.query("update public.kaec_hq_cash_reviews set input='{}' where id=$1",[row.id]));
 await db.query(review,[reviewer,row.id]);
 await assert.rejects(db.query("update public.kaec_hq_cash_reviews set review_note='Changed review note' where id=$1",[row.id]));
 await assert.rejects(db.query("delete from public.kaec_hq_cash_reviews where id=$1",[row.id]));
 const {rows:[grants]}=await db.query("select has_table_privilege('anon','public.kaec_hq_cash_reviews','SELECT') as anon_access,has_table_privilege('authenticated','public.kaec_hq_cash_reviews','INSERT') as browser_write,has_table_privilege('service_role','public.kaec_hq_cash_reviews','SELECT') as server_access");
 assert.equal(grants.anon_access,false);assert.equal(grants.browser_write,false);assert.equal(grants.server_access,true);
 console.log("HQ cash review SQL constraints, immutable audit history and privilege tests passed.");
}finally{await db.close();}
