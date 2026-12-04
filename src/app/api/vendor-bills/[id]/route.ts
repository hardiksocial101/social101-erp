import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { fileResponse } from "@/lib/file-response";
import { isFinance } from "@/lib/finance";
import { prisma } from "@/lib/prisma";

// A vendor's bill goes to the person who asked, and to the accountant and admins.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });
  const row = await prisma.vendorRequest.findUnique({ where: { id: (await params).id } });
  const allowed = row && (row.requestedById === account.employeeId || (await isFinance(account)));
  if (!row?.fileData || !row.mimeType || !allowed) return new Response("Not found", { status: 404 });
  return fileResponse(request, row.fileData, { mime: row.mimeType, name: row.fileName ?? "bill" });
}
