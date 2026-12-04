import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { canRunPayroll } from "@/lib/payroll-data";
import { payslipPdf } from "@/lib/payslip-pdf";
import { prisma } from "@/lib/prisma";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const slip = await prisma.payslip.findUnique({ where: { id: (await params).id }, include: { payrollRun: true } });
  const allowed =
    slip && ((await canRunPayroll(account.role)) || (slip.employeeId === account.employeeId && slip.payrollRun.status !== "DRAFT"));
  if (!slip || !allowed) return new Response("Not found", { status: 404 });
  const file = await payslipPdf(slip.id);
  return new Response(new Uint8Array(file.bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${file.filename}"`, "Cache-Control": "private, no-store" },
  });
}
