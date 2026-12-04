import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

// Receipts go to the person who claimed, and to HR and admins.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const claim = await prisma.reimbursement.findUnique({ where: { id: (await params).id } });
  const allowed = claim && (claim.employeeId === account.employeeId || account.role === "ADMIN" || account.role === "HR");
  if (!claim?.receiptData || !claim.receiptMime || !allowed) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(claim.receiptData), {
    headers: {
      "Content-Type": claim.receiptMime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(claim.receiptName ?? "receipt")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
