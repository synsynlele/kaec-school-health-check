import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFPage} from "pdf-lib";
import {embedReceiptLogo} from "@/lib/khpos/ops/fee-summary-receipt";
import type {KhposOpsPolicy} from "@/lib/khpos/ops/library";

const safe=(s:string)=>s.replace(/→/g," -> ").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,"-").replace(/•/g,"-").replace(/₦/g,"NGN ").normalize("NFKD").replace(/\p{Mark}/gu,"").replace(/[^\x20-\x7e\xa0-\xff\n]/g,"?");
export async function policyPdf(school:string,policy:KhposOpsPolicy,logo?:string|null){
 const version=policy.activeVersion;
 if(!version||policy.status!=="active"||version.status!=="active")throw new Error("Only an approved current policy can be downloaded.");
 const doc=await PDFDocument.create();doc.setTitle(safe(policy.name));doc.setAuthor(safe(school));
 const bold=await doc.embedFont(StandardFonts.HelveticaBold),regular=await doc.embedFont(StandardFonts.Helvetica);
 const accent=rgb(.05,.32,.31),ink=rgb(.12,.18,.24),muted=rgb(.32,.39,.46);
 const left=48,right=547,width=right-left;
 const image=logo?await embedReceiptLogo(doc,logo).catch(()=>null):null;
 let page:PDFPage=doc.addPage([595.28,841.89]),y=780;
 function wrapped(value:string,font:PDFFont,size:number,maxWidth:number){
  const result:string[]=[];
  for(const paragraph of safe(value).split("\n")){
   let line="";
   for(const word of paragraph.split(/\s+/).filter(Boolean)){
    const next=line?line+" "+word:word;
    if(font.widthOfTextAtSize(next,size)<=maxWidth){line=next;continue;}
    if(line)result.push(line);line="";
    let rest=word;
    while(rest&&font.widthOfTextAtSize(rest,size)>maxWidth){
     let cut=1;while(cut<rest.length&&font.widthOfTextAtSize(rest.slice(0,cut+1),size)<=maxWidth)cut++;
     result.push(rest.slice(0,cut));rest=rest.slice(cut);
    }
    line=rest;
   }
   result.push(line);
  }
  return result;
 }
 function text(value:string,size=11,font=regular,color=ink,indent=0){
  for(const line of wrapped(value,font,size,width-indent)){
   if(y<75){page=doc.addPage([595.28,841.89]);y=780;}
   if(line)page.drawText(line,{x:left+indent,y,size,font,color});
   y-=size*1.45;
  }
 }
 function section(title:string,items:string[]){
  if(!items.length)return;
  if(y<125){page=doc.addPage([595.28,841.89]);y=780;}
  y-=12;text(title,13,bold,accent);y-=4;
  for(const item of items){text(item);y-=6;}
 }
 if(image){const mark=image.scaleToFit(46,46);page.drawImage(image,{x:left,y:749,...mark});}
 text(school,17,bold,accent,image?62:0);
 text("CONTROLLED SCHOOL POLICY",10,bold,muted,image?62:0);
 y=Math.min(y,728);page.drawLine({start:{x:left,y},end:{x:right,y},color:accent,thickness:2});y-=32;
 text(policy.name,21,bold);y-=5;
 text("Policy: "+policy.code+" | Version "+version.version+" | Approved",10,bold,muted);
 text("Effective: "+(version.effectiveDate??"On approval")+" | Review: "+(version.reviewDate??"Not scheduled"),10,regular,muted);
 text("Responsible role: "+policy.ownerLabel,10,regular,muted);
 section("Purpose",[version.purpose]);section("Scope",[version.scope]);
 for(const [title,items] of [["Principles",version.principles],["Policy statements",version.policyStatements],["Roles and responsibilities",version.rolesResponsibilities],["Rules and requirements",version.rules],["Exceptions",version.exceptions],["Escalation",version.escalation],["Records and evidence",version.recordsEvidence]] as const)section(title,items);
 const pages=doc.getPages();
 pages.forEach((p,i)=>{p.drawLine({start:{x:left,y:54},end:{x:right,y:54},color:muted,thickness:.5});p.drawText("KHP-OS | Controlled copy - check the current version online.",{x:left,y:37,size:8,font:regular,color:muted});p.drawText(String(i+1)+" / "+pages.length,{x:right-35,y:37,size:8,font:regular,color:muted});});
 return new Uint8Array(await doc.save());
}
