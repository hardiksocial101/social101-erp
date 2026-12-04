import { record } from "@/lib/audit";
import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

// Attached files go to HR, and to employees who have been issued the document.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });

  const { id } = await params;
  const isHr = account.role === "ADMIN" || account.role === "HR";
  const document = await prisma.document.findFirst({
    where: { id, ...(!isHr && { issues: { some: { employeeId: account.employeeId, revokedAt: null } } }) },
  });
  if (!document?.fileData || !document.mimeType) return new Response("Not found", { status: 404 });

  if (!request.headers.get("range") && isHr) await record(account, "DOWNLOAD", `Opened the file of the document “${document.title}”`);
  return fileResponse(request, document.fileData, { mime: document.mimeType, name: document.fileName ?? "document" });
}
