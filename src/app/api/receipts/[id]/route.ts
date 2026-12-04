import { record } from "@/lib/audit";
import { fileResponse } from "@/lib/file-response";
import { canRunPayroll } from "@/lib/payroll-data";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

// Receipts go to the person who claimed, and to those who approve claims.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const claim = await prisma.reimbursement.findUnique({ where: { id: (await params).id } });
  const allowed = claim && (claim.employeeId === account.employeeId || canRunPayroll(account.role));
  if (!claim?.receiptData || !claim.receiptMime || !allowed) return new Response("Not found", { status: 404 });
  if (!request.headers.get("range") && claim.employeeId !== account.employeeId) await record(account, "DOWNLOAD", "Opened someone's expense receipt");
  return fileResponse(request, claim.receiptData, { mime: claim.receiptMime, name: claim.receiptName ?? "receipt" });
}
