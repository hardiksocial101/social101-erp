import { zipSync } from "fflate";
import { NextRequest } from "next/server";
import { record } from "@/lib/audit";
import { apiAccount } from "@/lib/chat";
import { canRunPayroll } from "@/lib/payroll-data";
import { payslipPdf } from "@/lib/payslip-pdf";
import { prisma } from "@/lib/prisma";

/** Every payslip of one month, as PDFs in a single download. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  if (!canRunPayroll(account.role)) return new Response("Not found", { status: 404 });
  const run = await prisma.payrollRun.findUnique({ where: { id: (await params).id }, include: { payslips: { select: { id: true } } } });
  if (!run) return new Response("Not found", { status: 404 });

  await record(account, "DOWNLOAD", `Downloaded every payslip for ${run.month}/${run.year}`, { alert: true });

  const files: Record<string, Uint8Array> = {};
  for (const slip of run.payslips) {
    const file = await payslipPdf(slip.id);
    files[file.filename] = new Uint8Array(file.bytes);
  }
  return new Response(new Uint8Array(zipSync(files)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="payslips-${run.year}-${String(run.month).padStart(2, "0")}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
