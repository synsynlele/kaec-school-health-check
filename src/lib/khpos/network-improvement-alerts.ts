import {createClient} from "@supabase/supabase-js";
import type {KhposAlert} from "./notifications";
type Row={id:string;status:"open"|"returned";priority:string;dueAt:string;updatedAt:string};
export async function getNetworkImprovementAlerts(organisationId:string,userId:string):Promise<KhposAlert[]>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return [];
 const {data,error}=await createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).rpc("kaec_hq_school_improvement_alerts",{p_actor:userId,p_org:organisationId});
 if(error)throw new Error("Network improvement reminders unavailable.");
 return (data as Row[]??[]).map<KhposAlert>(r=>({
  id:"network-improvement:"+r.id+":"+r.status+":"+r.updatedAt,
  title:r.status==="returned"?"Campus improvement returned for correction":r.priority==="critical"?"Critical campus improvement requires attention":"Campus improvement action due",
  detail:"Open Campus Readiness to view your assigned KNS network improvement action.",
  href:"/khpos/"+organisationId+"/campus-readiness",
  dueAt:r.dueAt,urgent:r.priority==="critical",level:r.priority==="critical"?"urgent":"action",category:"network_improvement"
 }));
}
