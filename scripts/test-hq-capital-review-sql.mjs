import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite();
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create table public.kaec_hq_members(user_id uuid primary key references auth.users(id),status text not null);
 create table public.kaec_hq_cash_reviews(id uuid primary key,as_of date not null,created_at timestamptz default now(),status text,created_by uuid,reviewed_by uuid);
 `);
 await db.query("insert into auth.users values ($1),($2),($3)",[id(1),id(2),id(3)]);
 await db.query("insert into kaec_hq_members values ($1,'active'),($2,'active'),($3,'active')",[id(1),id(2),id(3)]);
 await db.query("insert into kaec_hq_cash_reviews(id,as_of,status,created_by,reviewed_by) values ($1,(now() at time zone 'Africa/Lagos')::date,'verified',$2,$3)",[id(10),id(1),id(3)]);
 await db.exec(fs.readFileSync("supabase/migrations/20261225125000_kaec_hq_capital_review.sql","utf8"));
 const submit=async(kind="discretionary",gates={evidence:"pass",legal:"pass",quality:"pass"})=>{
   return (await db.query("insert into kaec_hq_capital_reviews(owner_id,input,created_by) values ($1,$2,$3) returning id",[id(2),JSON.stringify({ownerId:id(2),kind,amount:30000000,gates}),id(1)])).rows[0].id;
 };
 const reviewed=async(row,actor,decision="advanced",cash=id(10),score=80,headroom=40000000,verdict="Ready for review")=>{
   return db.query("update kaec_hq_capital_reviews set status=$1,reviewed_by=$2,reviewed_at=now(),review_note='Independent evidence verified',review_screen=$3,cash_review_id=$4 where id=$5",
     [decision,actor,JSON.stringify({verdict,score,cash:{id:cash,headroom}}),cash,row]);
 };
 const row=await submit();
 await assert.rejects(reviewed(row,id(1))); // cannot review own submission
 await assert.rejects(reviewed(row,id(2))); // owner cannot review
 await assert.rejects(reviewed(row,id(3),"advanced",null));
 await assert.rejects(reviewed(row,id(3),"advanced",id(10),69));
 await assert.rejects(reviewed(row,id(3),"advanced",id(10),80,29999999));
 await assert.rejects(reviewed(row,id(3),"advanced",id(10),80,40000000,"Hold"));
 await assert.rejects(db.query("update kaec_hq_capital_reviews set input='{}' where id=$1",[row]));
 await reviewed(row,id(3));
 await assert.rejects(reviewed(row,id(3),"deferred"));
 await assert.rejects(db.query("delete from kaec_hq_capital_reviews where id=$1",[row]));
 const blocked=await submit("discretionary",{evidence:"pass",legal:"fail",quality:"pass"});
 await assert.rejects(reviewed(blocked,id(3)));
 await reviewed(blocked,id(3),"deferred");
 const essential=await submit("essential");
 await assert.rejects(reviewed(essential,id(3)));
 await reviewed(essential,id(3),"escalated");
 const stale=await submit();
 await db.query("insert into kaec_hq_cash_reviews(id,as_of,created_at,status,created_by) values ($1,(now() at time zone 'Africa/Lagos')::date,now()+interval '1 second','submitted',$2)",[id(11),id(1)]);
 await assert.rejects(reviewed(stale,id(3))); // newer snapshot blocks old screen
 await reviewed(stale,id(3),"deferred");
 const {rows:[grants]}=await db.query("select has_table_privilege('anon','public.kaec_hq_capital_reviews','SELECT') as anon_access,has_table_privilege('authenticated','public.kaec_hq_capital_reviews','INSERT') as browser_write,has_table_privilege('service_role','public.kaec_hq_capital_reviews','SELECT') as server_access");
 assert.equal(grants.anon_access,false);assert.equal(grants.browser_write,false);assert.equal(grants.server_access,true);
 console.log("Capital review SQL integrity, independent decisions, current cash basis, essential escalation and access privileges passed.");
}finally{await db.close();}
