import { rosterServiceClient } from "@/lib/khpos/roster-schedule";
export async function deliverFamilyAbsenceEmails(){
 const key=process.env.RESEND_API_KEY?.trim(),from=process.env.EMAIL_FROM?.trim();
 if(!key||!from)return {configured:false,sent:0,failed:0};
 const db=rosterServiceClient();
 const {data,error}=await db.rpc("khpos_claim_family_absence_emails_server",{p_limit:25});
 if(error||!Array.isArray(data))return {configured:true,sent:0,failed:1};
 let sent=0,failed=0;
 await Promise.all(data.map(async(row:{id:string;email:string;school:string;day:string})=>{
  let ok=false;
  try{
   const result=await fetch("https://api.resend.com/emails",{method:"POST",signal:AbortSignal.timeout(10000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"khpos-family-absence/"+row.id},body:JSON.stringify({from,to:[row.email],subject:"School attendance notice",text:"A learner linked to your authorised parent contact at "+row.school+" was recorded absent on "+row.day+". Please contact the school to confirm attendance. If this message is unexpected, contact the school directly."})});
   ok=result.ok;
  }catch{}
  await db.rpc("khpos_finish_family_absence_email_server",{p_id:row.id,p_sent:ok});
  if(ok)sent++;else failed++;
 }));
 return {configured:true,sent,failed};
}
