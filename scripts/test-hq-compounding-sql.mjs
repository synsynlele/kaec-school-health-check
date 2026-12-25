import assert from "node:assert/strict";
import fs from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite(),id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table public.kaec_hq_members(user_id uuid primary key,status text);create table public.kaec_hq_capital_reviews(id uuid primary key,status text);create table public.kaec_hq_kns_portfolios(id uuid primary key,active boolean);");
 await db.query("insert into auth.users values ($1),($2),($3)",[id(1),id(2),id(3)]);
 await db.query("insert into kaec_hq_members values ($1,'active'),($2,'active'),($3,'active')",[id(1),id(2),id(3)]);
 await db.query("insert into kaec_hq_capital_reviews values ($1,'advanced'),($2,'submitted')",[id(10),id(11)]);
 await db.query("insert into kaec_hq_kns_portfolios values ($1,true),($2,false)",[id(20),id(21)]);
 await db.exec(fs.readFileSync("supabase/migrations/20261225130000_kaec_hq_compounding_reviews.sql","utf8"));
 const submit=async(kind,subject,input,cap=null,campus=null)=>(await db.query("insert into kaec_hq_compounding_reviews(kind,subject,input,owner_id,created_by,linked_capital_id,linked_campus_id) values($1,$2,$3,$4,$5,$6,$7) returning id",[kind,subject,JSON.stringify(input),id(2),id(1),cap,campus])).rows[0].id;
 const decide=(row,actor,status="verified")=>db.query("update kaec_hq_compounding_reviews set status=$1,reviewed_by=$2,reviewed_at=now(),review_note='Independent verification evidence' where id=$3",[status,actor,row]);
 const budget={month:"2027-01",centre:"khpos"};const b=await submit("budget","2027-01:khpos",budget);
 await assert.rejects(decide(b,id(1)));await assert.rejects(decide(b,id(2)));await decide(b,id(3));
 await assert.rejects(submit("budget","2027-01:khpos",budget));await assert.rejects(decide(b,id(3),"returned"));await assert.rejects(db.query("delete from kaec_hq_compounding_reviews where id=$1",[b]));
 const r=await submit("renewal","hosting",{reference:"hosting"});await assert.rejects(submit("renewal","hosting",{reference:"hosting"}));await decide(r,id(3),"returned");
 const r2=await submit("renewal","hosting",{reference:"hosting"});await decide(r2,id(3));
 const {rows}=await db.query("select id from kaec_hq_compounding_current where kind='renewal'");assert.equal(rows.length,1);assert.equal(rows[0].id,r2);
 await assert.rejects(submit("investment","2027-01:"+id(11),{proposal:id(11),month:"2027-01"},id(11)));
 await submit("investment","2027-01:"+id(10),{proposal:id(10),month:"2027-01"},id(10));
 await assert.rejects(submit("independence",id(21)+":3",{campus:id(21),year:"3",prior:1000,proposed:500},null,id(21)));
 await assert.rejects(submit("independence",id(20)+":3",{campus:id(20),year:"3",prior:1800,proposed:300},null,id(20)));
 await submit("independence",id(20)+":3",{campus:id(20),year:"3",prior:1800,proposed:200},null,id(20));
 const {rows:[g]}=await db.query("select has_table_privilege('anon','public.kaec_hq_compounding_reviews','SELECT') a,has_table_privilege('authenticated','public.kaec_hq_compounding_current','SELECT') b,has_table_privilege('service_role','public.kaec_hq_compounding_current','SELECT') c");assert.equal(g.a,false);assert.equal(g.b,false);assert.equal(g.c,true);
 console.log("Compounding review integrity, protected history, linked records, budget freeze and permission fixtures passed.");
}finally{await db.close();}
