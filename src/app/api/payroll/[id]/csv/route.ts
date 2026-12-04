import { NextRequest } from "next/server";
import { record } from "@/lib/audit";
import { apiAccount } from "@/lib/chat";
import { csvCell, type Breakdown } from "@/lib/payroll";
import { canRunPayroll } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  if (!canRunPayroll(account.role)) return new Response("Not found", { status: 404 });

  const { id } = await params;
  const run = await prisma.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
  if (!run) return new Response("Not found", { status: 404 });

  await record(account, "DOWNLOAD", `Downloaded the payroll sheet for ${run.month}/${run.year}`, { alert: true });

  const header = ["Employee code", "Name", "Unpaid days", "Gross", "PF", "ESI", "Professional tax", "TDS", "Other", "Reimbursements", "Net pay"];
  const rows = run.payslips.map((p) => {
    const d = JSON.parse(p.breakdown) as Breakdown;
    const of = (label: string) => d.deductionLines.find((l) => l.label === label)?.amount ?? 0;
    return [d.employee.code, d.employee.name, p.lopDays, p.grossPay, of("Provident fund"), of("ESI"), of("Professional tax"), of("TDS (income tax)"), of("Other deductions"), p.reimbursements, p.netPay];
  });
  const body = "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payroll-${run.year}-${String(run.month).padStart(2, "0")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
