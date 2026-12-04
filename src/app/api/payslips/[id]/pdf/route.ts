import { record, nameOf } from "@/lib/audit";
import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { canRunPayroll } from "@/lib/payroll-data";
import { payslipPdf } from "@/lib/payslip-pdf";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const slip = await prisma.payslip.findUnique({ where: { id: (await params).id }, include: { payrollRun: true } });
  const allowed =
    slip && (canRunPayroll(account.role) || (slip.employeeId === account.employeeId && slip.payrollRun.status !== "DRAFT"));
  if (!slip || !allowed) return new Response("Not found", { status: 404 });
  const file = await payslipPdf(slip.id);
  if (slip.employeeId !== account.employeeId) await record(account, "DOWNLOAD", `Downloaded the payslip of ${await nameOf(slip.employeeId)}, ${file.month}`);
  return fileResponse(request, file.bytes, { mime: "application/pdf", name: file.filename });
}
