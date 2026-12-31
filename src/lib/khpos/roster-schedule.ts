import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

type Mapping = {
  workspace_id: string;
  school_id: string;
  campus_id: string;
  source_class_id: string;
  destination_class_id: string;
  term_id: string;
};
export function rosterServiceClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url || !key) throw new Error("Roster database is unavailable.");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}

export async function rosterSchedule(mapping:Mapping, enabled?:boolean) {
  const db=rosterServiceClient();
  const table=db.from("learner_roster_sync_jobs");
  const scope={school_id:mapping.school_id,campus_id:mapping.campus_id,workspace_id:mapping.workspace_id,destination_class_id:mapping.destination_class_id,term_id:mapping.term_id};
  if(enabled===true) throw new Error("Automatic sync is disabled. Import manually.");
  if(enabled===false) {
    const {error}=await table.update({enabled:false,revision:randomUUID()}).match(scope).eq("enabled",true);
    if(error) throw error;
  }
  const {data,error}=await table.select("enabled,last_run,last_status,review_count").match(scope).maybeSingle();
  if(error) throw error;
  return data;
}

type SourceSelection = {workspace:string; school?:string; campus?:string; classId?:string; term?:string; after?:string|null};

export async function fetchRosterPage(selection:SourceSelection) {
  const key=process.env.KSI_ROSTER_BRIDGE_KEY?.trim();
  if(!key || key.length<32) throw new Error("Roster bridge unavailable.");
  const endpoint=new URL(process.env.KSI_ROSTER_URL || "https://www.ksi.name.ng/api/integrations/khpos/roster");
  if(endpoint.protocol!=="https:") throw new Error("HTTPS required.");
  return fetch(endpoint,{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),
    headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({action:"export",...selection}),
  });
}
