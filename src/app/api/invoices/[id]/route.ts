import { fileResponse } from "@/lib/file-response";
import { NextRequest } from "next/server";
import { moduleAccount } from "@/lib/access";
import { currentClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";

// Invoice PDFs go to admins and accountants, and to the client the invoice belongs to.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const invoice = await prisma.clientInvoice.findUnique({ where: { id: (await params).id } });
  const client = await currentClientUser();
  let allowed = Boolean(invoice && !invoice.awaitingReview && client && !client.mustChangePassword && client.clientId === invoice.clientId);
  if (invoice && !allowed) {
    allowed = Boolean(await moduleAccount("finance"));
  }
  if (!invoice?.fileData || !allowed) return new Response("Not found", { status: 404 });
  return fileResponse(request, invoice.fileData, { mime: "application/pdf", name: invoice.fileName ?? "invoice.pdf" });
}
