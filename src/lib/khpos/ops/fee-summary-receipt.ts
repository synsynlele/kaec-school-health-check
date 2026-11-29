import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type Receipt = { school: string; name: string; admission?: string; through: string; total: number; paid: number; outstanding: number; otherPaid: number };

export async function feeSummaryReceipt(data: Receipt) {
  const doc = await PDFDocument.create();
  doc.setTitle("Learner fee summary receipt");
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.09, 0.16, 0.22);
  const accent = rgb(0.06, 0.42, 0.36);
  const safe = (text: string) => text.normalize("NFKD").replace(/\p{Mark}/gu, "")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
  const write = (text: string, y: number, size: number, emphasis = false) =>
    page.drawText(safe(text), { x: 48, y, size, font: emphasis ? bold : font, color: ink, maxWidth: 499, lineHeight: size + 4 });
  const money = (kobo: number) => "NGN " + (kobo/100).toLocaleString("en-NG", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  page.drawRectangle({ x: 48, y: 778, width: 499, height: 4, color: accent });
  write(data.school, 751, 14, true);
  write("Learner fee summary receipt", 697, 25, true);
  write(data.name, 646, 15, true);
  if (data.admission) write("Admission number: " + data.admission, 604, 11);
  write("Balances through " + data.through + " (Lagos time)", 580, 11);
  write("Fees billed after waivers and discounts", 527, 12);
  write(money(data.total), 506, 15, true);
  write("Paid towards invoices", 464, 12);
  write(money(data.paid), 443, 15, true);
  write("Outstanding fees", 401, 12);
  write(money(data.outstanding), 380, 17, true);
  write("Other payments recorded outside invoices", 334, 12);
  write(money(data.otherPaid), 313, 15, true);
  write("Other payments may later be applied to invoices. Check this summary for the recorded outstanding balance.", 270, 10);
  return new Response(new Uint8Array(await doc.save()), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="learner-fee-summary.pdf"',
    "Cache-Control": "private, no-store",
  } });
}
