import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { rosterServiceClient } from "@/lib/khpos/roster-schedule";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 try{
  const secret=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
  const expected=Buffer.from("Bearer "+secret), supplied=Buffer.from(request.headers.get("authorization")??"");
  if(!secret||secret.length<32||expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return json({error:"School connection unavailable."},403);
  const raw=await request.text();
  if(raw.length>1024)return json({error:"Invalid request."},400);
  const {workspace}=z.object({workspace:z.uuid()}).parse(JSON.parse(raw));
  const db=rosterServiceClient();
  const {data,error}=await db.from("khpos_integrations").select("organisation_id").eq("provider","ksi").eq("status","active").eq("external_tenant_id",workspace).limit(100);
  if(error)return json({error:"School connection lookup failed."},503);
  const ids=[...new Set((data??[]).map(row=>row.organisation_id))];
  if(!ids.length)return json({schools:[]});
  const {data:schools,error:schoolError}=await db.from("organisations").select("id,name").in("id",ids).eq("status","active").eq("partner_status","active").order("name");
  if(schoolError)return json({error:"School connection lookup failed."},503);
  return json({schools:schools??[]});
 }catch{return json({error:"School connection lookup failed."},400);}
}
