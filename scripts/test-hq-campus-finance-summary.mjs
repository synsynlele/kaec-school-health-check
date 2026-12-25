import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite();
const id=n=>("00000000-0000-4000-8000-"+String(n).padStart(12,"0"));
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema khpos_private;
 create table public.kaec_hq_members(user_id uuid primary key,email text,role text,status text,additional_roles text[]);
 create table public.organisations(id uuid primary key,name text,status text);
 create table public.khpos_ops_campuses(id uuid primary key,organisation_id uuid,name text,status text);
 create table public.kaec_hq_kns_portfolios(id uuid primary key,organisation_id uuid,campus_id uuid,active boolean);
 create table public.fixture_school_scope(actor uuid,school uuid,campus uuid);
 create function khpos_private.finance_access(uuid,uuid,uuid,boolean) returns boolean language sql stable as $$
 select $4 and exists(select 1 from public.fixture_school_scope where actor=$1 and school=$2 and campus=$3) $$;
 create function khpos_private.finance_summary(uuid,uuid,date,date) returns jsonb language sql stable as $$
 select jsonb_build_object('feeReceipts',300000,'otherIncome',10000,'expenses',210000,'netCashFlow',100000,
 'cash',1000000,'overdue',500000,'entries',10,'invoices',4,'unreconciled',1,'reconciliationComplete',false,
 'accounts',jsonb_build_array(jsonb_build_object('name','PRIVATE BANK DETAIL')),
 'categories',jsonb_build_array('PRIVATE CATEGORY'),'timeline',jsonb_build_array('PRIVATE TIMELINE')) $$;
 `);
 await db.query("insert into kaec_hq_members values ($1,'vision@example.test','vision_custodian','active','{}'),($2,'finance@example.test','finance_steward','active','{}'),($3,'worker@example.test','team_member','active','{}'),($4,'additional@example.test','team_member','active','{finance_steward}'),($5,'suspended@example.test','vision_custodian','suspended','{}')",[id(1),id(2),id(3),id(4),id(5)]);
 await db.query("insert into organisations values ($1,'KNS','active'),($2,'Independent client','active')",[id(10),id(11)]);
 await db.query("insert into khpos_ops_campuses values ($1,$4,'Igando','active'),($2,$4,'Ojo','active'),($3,$5,'Client','active')",[id(20),id(21),id(22),id(10),id(11)]);
 await db.query("insert into kaec_hq_kns_portfolios values ($1,$3,$4,true),($2,$3,$5,true)",[id(30),id(31),id(10),id(20),id(21)]);
 await db.query("insert into fixture_school_scope values ($1,$5,$6),($1,$8,$9),($2,$5,$6),($3,$5,$6),($4,$5,$7)",[id(1),id(3),id(4),id(5),id(10),id(20),id(21),id(11),id(22)]);
 await db.exec(fs.readFileSync("supabase/migrations/20261225124000_kaec_hq_campus_finance_summary.sql","utf8"));
 const list=async(actor,email)=>(await db.query("select public.kaec_hq_campus_finance_summary($1,$2) as result",[actor,email])).rows[0].result;
 const detail=async(actor,email,portfolio)=>(await db.query("select public.kaec_hq_campus_finance_summary($1,$2,$3,current_date-2,current_date-1) as result",[actor,email,portfolio])).rows[0].result;
 const vision=await list(id(1),"vision@example.test");
 assert.deepEqual(vision.campuses.map(c=>c.id),[id(30)]);
 assert.deepEqual((await list(id(2),"finance@example.test")).campuses,[]);
 assert.deepEqual((await list(id(4),"additional@example.test")).campuses.map(c=>c.id),[id(30)]);
 await assert.rejects(list(id(3),"worker@example.test"));
 await assert.rejects(list(id(5),"suspended@example.test"));
 await assert.rejects(list(id(1),"wrong@example.test"));
 await assert.rejects(detail(id(1),"vision@example.test",id(31)));
 await assert.rejects(detail(id(1),"vision@example.test",id(99)));
 await assert.rejects(detail(id(2),"finance@example.test",id(30)));
 const {summary}=await detail(id(1),"vision@example.test",id(30));
 assert.equal(summary.netCashFlow,100000);assert.equal(summary.ledgerCash,1000000);assert.equal(summary.reconciliationComplete,false);
 assert(!JSON.stringify(summary).includes("PRIVATE"));
 assert(!("accounts" in summary));
 await db.query("update kaec_hq_kns_portfolios set active=false where id=$1",[id(30)]);
 assert.deepEqual((await list(id(1),"vision@example.test")).campuses,[]);
 await assert.rejects(detail(id(1),"vision@example.test",id(30)));
 const {rows:[grant]}=await db.query("select has_function_privilege('anon','public.kaec_hq_campus_finance_summary(uuid,text,uuid,date,date)','EXECUTE') as anon,has_function_privilege('service_role','public.kaec_hq_campus_finance_summary(uuid,text,uuid,date,date)','EXECUTE') as service");
 assert.equal(grant.anon,false);assert.equal(grant.service,true);
 const api=fs.readFileSync("src/app/api/khpos/hq/campus-finance/route.ts","utf8");
 assert.match(api,/requireHqFinanceAccess\(user\)/);assert.match(api,/p_actor:user.id,p_email:user.email/);
 console.log("HQ campus finance scope intersection, read-only totals, privacy and function privileges passed.");
}finally{await db.close();}
