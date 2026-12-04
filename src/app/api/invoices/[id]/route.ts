import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { apiAccount } from "@/lib/chat";
import { canManageClients } from "@/lib/permissions";
import { currentClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";

// Invoice PDFs go to managers, and to the client the invoice belongs to.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const invoice = await prisma.clientInvoice.findUnique({ where: { id: (await params).id } });
  const client = await currentClientUser();
  let allowed = Boolean(invoice && client && !client.mustChangePassword && client.clientId === invoice.clientId);
  if (invoice && !allowed) {
    const staff = await apiAccount();
    allowed = Boolean(staff && canManageClients(staff.role));
  }
  if (!invoice?.fileData || !allowed) return new Response("Not found", { status: 404 });
  return fileResponse(request, invoice.fileData, { mime: "application/pdf", name: invoice.fileName ?? "invoice.pdf" });
}
