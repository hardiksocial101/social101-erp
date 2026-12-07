import "server-only";

import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { hoursRows, monthLabel, type Breakdown, type Line } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

// The built-in PDF fonts cover Latin text only: no rupee sign, so amounts are written "Rs.".
const money = (n: number) => `Rs. ${Math.round(n).toLocaleString("en-IN")}`;
const printable = (s: string) => s.replace(/₹/g, "Rs.").replace(/[^\x20-\x7E -ÿ]/g, "?");

export async function payslipPdf(payslipId: string) {
  const slip = await prisma.payslip.findUniqueOrThrow({ where: { id: payslipId }, include: { payrollRun: true } });
  const detail = JSON.parse(slip.breakdown) as Breakdown;
  const settings = await getSettings();
  const month = monthLabel(slip.payrollRun.year, slip.payrollRun.month);

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.07, 0.04);
  const orange = rgb(0.77, 0.33, 0.1);
  let y = 790;
  const text = (value: string, x: number, size = 10, font = regular, color = ink) =>
    page.drawText(printable(value).slice(0, 90), { x, y, size, font, color });
  const right = (value: string, font = regular, size = 10) =>
    page.drawText(printable(value), { x: 545 - font.widthOfTextAtSize(printable(value), size), y, size, font, color: ink });
  const rule = (above = 6) => page.drawLine({ start: { x: 50, y: y + above }, end: { x: 545, y: y + above }, thickness: 0.6, color: rgb(0.85, 0.8, 0.7) });

  text(settings.name, 50, 18, bold, orange);
  right(`Payslip - ${month}`, bold, 12);
  y -= 16;
  for (const line of (settings.address ?? "").split("\n").filter(Boolean).slice(0, 4)) {
    text(line, 50, 9);
    y -= 12;
  }
  y -= 14;
  rule();
  for (const [label, value] of [
    ["Name", detail.employee.name],
    ["Employee code", detail.employee.code],
    ["Designation", detail.employee.designation],
    ["Department", detail.employee.department || "-"],
    ["Days in month", String(detail.daysInMonth)],
    ["Unpaid days", String(slip.lopDays)],
    ...hoursRows(detail.hours),
  ]) {
    y -= 15;
    text(label, 50);
    text(value, 200, 10, bold);
  }
  const block = (title: string, lines: Line[], total: number) => {
    y -= 30;
    text(title, 50, 11, bold, orange);
    for (const line of lines) {
      y -= 15;
      text(line.label.slice(0, 70), 50);
      right(money(line.amount));
    }
    y -= 19;
    rule(13);
    text("Total", 50, 10, bold);
    right(money(total), bold);
  };
  block("Earnings", detail.earnings, slip.grossPay);
  block("Deductions", detail.deductionLines, slip.deductions);
  if (detail.claims?.length) block("Reimbursements (not taxed)", detail.claims.slice(0, 12), slip.reimbursements);
  y -= 40;
  text("Net pay", 50, 14, bold);
  right(money(slip.netPay), bold, 14);
  y -= 40;
  text("This is a computer-generated payslip.", 50, 8);

  const bytes = await pdf.save();
  const filename = `payslip-${detail.employee.code}-${slip.payrollRun.year}-${String(slip.payrollRun.month).padStart(2, "0")}.pdf`.replace(/[^\w.-]/g, "_");
  return { bytes: Buffer.from(bytes), filename, month, employeeId: slip.employeeId, status: slip.payrollRun.status };
}
