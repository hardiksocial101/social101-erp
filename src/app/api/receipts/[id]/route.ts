import { fileResponse } from "@/lib/file-response";
import { isFinance } from "@/lib/finance";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

// Receipts go to the person who claimed, and to the accountant and admins.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const claim = await prisma.reimbursement.findUnique({ where: { id: (await params).id } });
  const allowed = claim && (claim.employeeId === account.employeeId || isFinance(account));
  if (!claim?.receiptData || !claim.receiptMime || !allowed) return new Response("Not found", { status: 404 });
  return fileResponse(request, claim.receiptData, { mime: claim.receiptMime, name: claim.receiptName ?? "receipt" });
}
