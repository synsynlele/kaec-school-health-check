import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

type Receipt = { school: string; name: string; admission?: string; through: string; total: number; paid: number; outstanding: number; otherPaid: number;
  terms?: { term: string; session: string; total: number; paid: number; outstanding: number }[];
  enrolledTerm?: string | null; enrolledSession?: string | null;
};
const ink = rgb(0.09, 0.16, 0.22);
const accent = rgb(0.06, 0.34, 0.32);
const muted = rgb(0.31, 0.37, 0.42);
const pale = rgb(0.92, 0.96, 0.95);
const line = rgb(0.83, 0.88, 0.88);
const white = rgb(1, 1, 1);

export async function embedReceiptLogo(doc: PDFDocument, logo: string) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
  if (!match || logo.length>110000) throw new Error("Choose a PNG or JPEG school logo.");
  const bytes = Buffer.from(match[2],"base64");
  if(match[1]==="png" && (bytes.length<24 || bytes.readUInt32BE(16)>1024 || bytes.readUInt32BE(20)>1024)) {
    throw new Error("Choose a logo no larger than 1024 pixels per side.");
  }
  const image=await (match[1]==="png" ? doc.embedPng(bytes) : doc.embedJpg(bytes));
  if(image.width>1024 || image.height>1024) throw new Error("Choose a logo no larger than 1024 pixels per side.");
  return image;
}

export async function validateReceiptLogo(logo:string) {
  await embedReceiptLogo(await PDFDocument.create(),logo);
}

export async function feeSummaryReceipt(data: Receipt, logo?: string | null) {
  const doc = await PDFDocument.create();
  doc.setTitle("Learner fee summary receipt");
  let page = doc.addPage([595.28, 841.89]);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const left=48, right=547, width=right-left;
  const safe = (text: string) => text.normalize("NFKD").replace(/\p{Mark}/gu, "")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
  function text(value:string,x:number,y:number,size:number,font:PDFFont=normal,color=ink,rightAligned=false) {
    const content=safe(value);
    page.drawText(content,{x:rightAligned ? x-font.widthOfTextAtSize(content,size) : x,y,size,font,color});
  }
  function fit(value:string,max:number,size:number,font:PDFFont) {
    const content=safe(value);
    if(font.widthOfTextAtSize(content,size)<=max) return content;
    let end=content.length;
    while(end>0 && font.widthOfTextAtSize(content.slice(0,end)+"...",size)>max) end--;
    return content.slice(0,end).trimEnd()+"...";
  }
  const money = (kobo: number) => "NGN " + (kobo/100).toLocaleString("en-NG", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const image = logo ? await embedReceiptLogo(doc,logo).catch(()=>null) : null;
  if(image) {
    const mark=image.scaleToFit(56,56);
    page.drawImage(image,{x:left+(56-mark.width)/2,y:733+(56-mark.height)/2,...mark});
  }
  const schoolX=image ? left+72 : left;
  text(fit(data.school,right-schoolX,22,bold),schoolX,754,22,bold);
  page.drawRectangle({x:left,y:716,width,height:3,color:accent});

  text("LEARNER",left,673,10,bold,accent);
  text(fit(data.name,280,17,bold),left,648,17,bold);
  if(data.admission) text(fit("Admission "+data.admission,280,10,normal),left,627,10,normal,muted);

  page.drawRectangle({x:351,y:632,width:196,height:56,color:pale});
  text("FEE SUMMARY RECEIPT",365,665,11,bold,accent);
  text("Balances through "+data.through,365,647,10,normal,muted);

  page.drawRectangle({x:left,y:574,width,height:28,color:accent});
  text("DESCRIPTION",left+13,584,10,bold,white);
  text("AMOUNT",right-13,584,10,bold,white,true);
  const rows = [
    ["Fees billed after waivers and discounts",data.total],
    ["Paid towards invoices",data.paid],
    ["Other payments recorded outside invoices",data.otherPaid],
  ] as const;
  rows.forEach(([label,amount],index)=>{
    const y=548-index*33;
    text(label,left+13,y,11);
    text(money(amount),right-13,y,11,bold,ink,true);
    page.drawLine({start:{x:left,y:y-12},end:{x:right,y:y-12},thickness:0.7,color:line});
  });
  page.drawRectangle({x:left,y:420,width,height:38,color:pale});
  text("Outstanding fees",left+13,434,13,bold,accent);
  text(money(data.outstanding),right-13,434,14,bold,accent,true);
  if(data.otherPaid) text("Payments recorded outside invoices may later be applied to fees.",left,396,10,normal,muted);

  function footer() {
    page.drawLine({start:{x:left,y:76},end:{x:right,y:76},thickness:0.7,color:line});
    text("Issued through KHP-OS",left,59,9,normal,muted);
  }
  const terms=data.terms ?? [];
  function termHeader(y:number) {
    text("Fees by term and academic session",left,y,13,bold,accent);
    page.drawRectangle({x:left,y:y-32,width,height:21,color:pale});
    text("Term / Session",left+8,y-25,9,bold);
    text("Billed",left+294,y-25,9,bold,ink,true);
    text("Paid",left+390,y-25,9,bold,ink,true);
    text("Outstanding",right-8,y-25,9,bold,ink,true);
  }
  if(terms.length) {
    let y=356;
    termHeader(y);
    y-=50;
    for(const term of terms) {
      if(y<98) {
        footer();
        page=doc.addPage([595.28,841.89]);
        text(fit(data.school,width,18,bold),left,771,18,bold);
        text(fit(data.name,width,12,normal),left,745,12,normal,muted);
        y=708;
        termHeader(y);
        y-=50;
      }
      text(fit(term.term+" / "+term.session,172,9,normal),left+8,y,9);
      text(money(term.total),left+294,y,9,normal,ink,true);
      text(money(term.paid),left+390,y,9,normal,ink,true);
      text(money(term.outstanding),right-8,y,9,bold,ink,true);
      page.drawLine({start:{x:left,y:y-7},end:{x:right,y:y-7},thickness:0.5,color:line});
      y-=20;
    }
  } else if(data.enrolledTerm && data.enrolledSession) {
    text(fit("Enrolled term: "+data.enrolledTerm+" / "+data.enrolledSession,width,11,normal),left,356,11);
  }
  footer();
  return new Response(new Uint8Array(await doc.save()), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="learner-fee-summary.pdf"',
    "Cache-Control": "private, no-store",
  } });
}
