"use client";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
export type ManualSyncKind="roster"|"family";
export type ManualSyncRun={id:string;campusId:string;kind:ManualSyncKind;sourceClassId:string|null;classId:string|null;termId:string|null;selectionCount:number;step:number;nextCursor:string|null;synced:number;review:number;status:"pending"|"partial"|"interrupted"|"complete"|"review"|"stopped";failure:string|null;startedAt:string;updatedAt:string;reviewIds:string[]};
export type ManualDetail={name?:string;admission?:string;sourceId?:string;result:"synced"|"review";message?:string};
export const manualSyncFinished=(run:ManualSyncRun)=>run.status==="review"||run.status==="complete"||run.status==="stopped";
export async function manualSyncRequest(school:string,campus:string,kind:ManualSyncKind,input:Record<string,unknown>) {
 const session=(await createBrowserSupabaseClient()?.auth.getSession())?.data.session;
 if(!session)throw new Error("Sign in to continue.");
 const response=await fetch("/api/khpos/ops/manual-sync/"+school,{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({...input,campus,kind})});
 const body=await response.json();if(!response.ok)throw new Error(body.error||"Check the saved sync run before retrying.");return body;
}
export async function continueManualSync(school:string,campus:string,kind:ManualSyncKind,initial:ManualSyncRun,onProgress:(run:ManualSyncRun,details:ManualDetail[])=>void,shouldContinue:()=>boolean=()=>true) {
 let current=initial;
 while(shouldContinue()&&!manualSyncFinished(current)) {
  const result=await manualSyncRequest(school,campus,kind,{action:"step",runId:current.id,step:current.step}) as {run:ManualSyncRun;details?:ManualDetail[]};
  current=result.run;onProgress(current,result.details??[]);
  if(current.status==="interrupted")break;
 }
 return current;
}
