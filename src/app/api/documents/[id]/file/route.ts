import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

// Attached files go to HR, and to employees who have been issued the document.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const account = await apiAccount();
  if (!account) return new Response("Sign in first", { status: 401 });

  const { id } = await params;
  const isHr = account.role === "ADMIN" || account.role === "HR";
  const document = await prisma.document.findFirst({
    where: { id, ...(!isHr && { issues: { some: { employeeId: account.employeeId, revokedAt: null } } }) },
  });
  if (!document?.fileData || !document.mimeType) return new Response("Not found", { status: 404 });

  const inline = document.mimeType === "application/pdf" || document.mimeType.startsWith("image/");
  return new Response(new Uint8Array(document.fileData), {
    headers: {
      "Content-Type": document.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(document.fileName ?? "document")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
