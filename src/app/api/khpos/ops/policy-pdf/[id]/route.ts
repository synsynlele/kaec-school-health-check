import {UUID_RE} from "@/lib/http";
import {bearerTokenFromRequest,verifyKhposAccessToken} from "@/lib/khpos/auth";
import {getKhposOpsLibrary} from "@/lib/khpos/ops/library";
import {rosterServiceClient} from "@/lib/khpos/roster-schedule";
import {policyPdf} from "@/lib/khpos/ops/policy-pdf";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params,query=new URL(request.url).searchParams,policyId=query.get("policy"),versionId=query.get("version");
 if(!UUID_RE.test(id)||!policyId||!UUID_RE.test(policyId)||!versionId||!UUID_RE.test(versionId))return Response.json(null,{status:400,headers});
 const token=bearerTokenFromRequest(request);if(!token)return Response.json(null,{status:401,headers});
 try{
  const user=await verifyKhposAccessToken(token),library=await getKhposOpsLibrary(id,user.id);
  const policy=library.policies.find(p=>p.id===policyId&&p.activeVersion?.id===versionId&&p.status==="active");
  if(!policy)return Response.json({error:"Current approved policy unavailable."},{status:404,headers});
  const {data:branding}=await rosterServiceClient().from("khpos_receipt_branding").select("logo_data").eq("school_id",id).maybeSingle();
  const filename=policy.code.replace(/[^a-zA-Z0-9_-]/g,"_")+"-v"+policy.activeVersion!.version+".pdf";
  return new Response(await policyPdf(library.organisation.name,policy,branding?.logo_data),{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+filename+'"'}});
 }catch{return Response.json({error:"Approved policy download unavailable."},{status:503,headers});}
}
