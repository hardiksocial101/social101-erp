"use server";

// Retainers, invoices, payments, the imported Tally ledger and client portal accounts. Admins and accountants only.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { parseLedger } from "@/lib/billing";
import { clientAccess } from "@/lib/client-access";
import { requireRole, verifySession } from "@/lib/dal";
import { field, readForm } from "@/lib/forms";
import { rupees } from "@/lib/payroll";
import { notify } from "@/lib/notify";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { protectBytes } from "@/lib/vault";
import { adminIds } from "@/lib/retainers";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const DENIED = "Only the admin or accountant can change billing.";

async function allowed(clientId: string) {
  return Boolean((await clientAccess(await verifySession(), clientId, { billing: true }))?.canSeeBilling);
}

const refresh = (clientId: string) => revalidatePath(`/clients/${clientId}/billing`);

const BillingDetails = {
  legalName: field.text(200),
  gstin: field.text(20),
  billingEmail: field.text(150),
  billingAddress: field.text(1000),
  billingTerms: field.text(1000),
};

export async function saveBillingDetails(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm(BillingDetails, formData);
  if (!v.ok) return { error: v.error };
  const blank = Object.fromEntries(Object.entries(v.data).map(([k, value]) => [k, value || null]));
  await prisma.client.update({ where: { id: clientId }, data: blank });
  await record(session, "MONEY", `Changed the billing details of ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
  return { ok: true, message: "Billing details saved." };
}

// ----- The monthly retainer. It changes only when an admin approves, or sets it themselves. -----

function refreshRetainer(clientId: string) {
  refresh(clientId);
  for (const path of ["/dashboard", "/allocation", "/kpis"]) revalidatePath(path);
}

const Retainer = {
  amount: z.string().trim().min(1, "Enter the amount, or 0 for no retainer.").transform(Number).pipe(z.number("Enter a number.").min(0, "Amounts can't be negative.").max(100_000_000)),
  note: field.text(500),
};

export async function proposeRetainer(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm(Retainer, formData);
  if (!v.ok) return { error: v.error };
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { name: true, monthlyFee: true } });
  if (!client) return { error: "Client not found." };
  const { amount, note } = v.data;
  const previous = client.monthlyFee ?? 0;
  if (amount === previous) return { error: "That is already the retainer." };
  const approver = session.role === "ADMIN";
  const now = new Date();
  await prisma.$transaction([
    // Only the latest figure is ever up for approval.
    prisma.retainerRequest.updateMany({ where: { clientId, status: "PENDING" }, data: { status: "REPLACED", decidedAt: now } }),
    prisma.retainerRequest.create({
      data: { clientId, amount, previous, note: note || null, requestedById: session.employeeId, ...(approver && { status: "APPROVED", decidedById: session.employeeId, decidedAt: now }) },
    }),
    ...(approver ? [prisma.client.update({ where: { id: clientId }, data: { monthlyFee: amount || null } })] : []),
  ]);
  if (!approver) {
    await notify(await adminIds(), { type: "RETAINER", title: `Retainer to approve: ${client.name}, ${rupees(amount)} a month`, body: note || session.name, link: `/clients/${clientId}/billing` }, session.employeeId);
  }
  await record(session, "MONEY", `${approver ? "Set" : "Asked to change"} the retainer of ${client.name}: ${rupees(previous)} to ${rupees(amount)}`);
  refreshRetainer(clientId);
  return { ok: true, message: approver ? "Retainer updated." : "Sent to the admin for approval." };
}

export async function decideRetainer(requestId: string, formData: FormData) {
  await requireModule("finance");
  const session = await requireRole(["ADMIN"]);
  const decision = String(formData.get("decision"));
  if (decision !== "approve" && decision !== "reject") return;
  const request = await prisma.retainerRequest.findUnique({ where: { id: requestId }, include: { client: { select: { name: true } } } });
  if (!request || request.status !== "PENDING") return;
  const status = decision === "approve" ? "APPROVED" : "REJECTED";
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const done = await prisma.$transaction(async (tx) => {
    // Claiming it first means a figure that was replaced or withdrawn meanwhile can't slip through.
    const claim = await tx.retainerRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: { status, decidedById: session.employeeId, decidedAt: new Date(), decisionNote: note || null } });
    if (claim.count && status === "APPROVED") await tx.client.update({ where: { id: request.clientId }, data: { monthlyFee: request.amount || null } });
    return claim.count > 0;
  });
  if (!done) return;
  await record(session, "MONEY", `${status === "APPROVED" ? "Approved" : "Declined"} a retainer of ${rupees(request.amount)} for ${request.client.name}`);
  await notify([request.requestedById], { type: "RETAINER", title: `Retainer for ${request.client.name} ${status === "APPROVED" ? "approved" : "declined"}`, body: note || undefined, link: `/clients/${request.clientId}/billing` }, session.employeeId);
  refreshRetainer(request.clientId);
}

export async function withdrawRetainer(requestId: string) {
  const session = await requireModule("finance");
  const request = await prisma.retainerRequest.findUnique({ where: { id: requestId } });
  if (!request || (request.requestedById !== session.employeeId && session.role !== "ADMIN")) return;
  await prisma.retainerRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: { status: "WITHDRAWN", decidedAt: new Date() } });
  await record(session, "MONEY", "Withdrew a retainer request");
  refreshRetainer(request.clientId);
}

export async function addInvoice(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm({ number: field.required(60, "Enter the invoice number."), date: field.date, dueDate: field.date, amount: field.money, periodStart: field.date, periodEnd: field.date, note: field.text(1000) }, formData);
  if (!v.ok) return { error: v.error };
  if (v.data.amount <= 0) return { error: "Enter the invoice amount." };
  if (v.data.periodEnd < v.data.periodStart) return { error: "The work period ends before it starts." };
  if (await prisma.clientInvoice.findFirst({ where: { clientId, number: v.data.number } })) return { error: "That invoice number already exists for this client." };

  let attachment = {};
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 4 * 1024 * 1024) return { error: "The PDF must be 4 MB or smaller." };
    const fileData = new Uint8Array(await file.arrayBuffer());
    if (!(fileData[0] === 0x25 && fileData[1] === 0x50 && fileData[2] === 0x44 && fileData[3] === 0x46)) return { error: "Attach the invoice as a PDF." };
    attachment = { fileName: file.name.slice(0, 150), fileData: await protectBytes(fileData) };
  }
  const { date, dueDate, periodStart, periodEnd, note, ...rest } = v.data;
  await prisma.clientInvoice.create({
    data: { clientId, ...rest, note: note || null, date: new Date(date), dueDate: new Date(dueDate), periodStart: new Date(periodStart), periodEnd: new Date(periodEnd), ...attachment },
  });
  await record(session, "MONEY", `Added invoice ${v.data.number} for ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
  return { ok: true, message: "Invoice added." };
}

export async function addPayment(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm({ invoiceId: field.required(40, "Choose an invoice."), date: field.date, amount: field.money, reference: field.text(150) }, formData);
  if (!v.ok) return { error: v.error };
  const invoice = await prisma.clientInvoice.findFirst({ where: { id: v.data.invoiceId, clientId }, include: { payments: true } });
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.tallyId) return { error: "This invoice follows Tally. Record the receipt there." };
  const outstanding = invoice.amount - invoice.payments.reduce((t, p) => t + p.amount, 0);
  if (v.data.amount <= 0 || v.data.amount > outstanding + 0.5) return { error: `Enter an amount up to ${rupees(outstanding)}.` };
  await prisma.clientPayment.create({ data: { invoiceId: invoice.id, date: new Date(v.data.date), amount: v.data.amount, reference: v.data.reference || null } });
  await record(session, "MONEY", `Recorded ${rupees(v.data.amount)} against invoice ${invoice.number}`);
  refresh(clientId);
  return { ok: true, message: "Payment recorded." };
}

export async function removePayment(clientId: string, paymentId: string) {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return;
  await prisma.clientPayment.deleteMany({ where: { id: paymentId, tallyId: null, invoice: { clientId } } });
  await record(session, "DELETED", `Removed a payment from ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
}

export async function removeInvoice(clientId: string, invoiceId: string) {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return;
  // An invoice with money recorded against it stays.
  await prisma.clientInvoice.deleteMany({ where: { id: invoiceId, clientId, tallyId: null, payments: { none: {} } } });
  await record(session, "DELETED", `Removed an invoice from ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
}

export async function importLedger(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the CSV file." };
  if (file.size > 2 * 1024 * 1024) return { error: "The file must be 2 MB or smaller." };
  const parsed = parseLedger(await file.text());
  if ("error" in parsed) return { error: parsed.error };
  // Each import replaces the previous one, so the portal always mirrors the latest export.
  await prisma.$transaction([
    prisma.ledgerEntry.deleteMany({ where: { clientId } }),
    prisma.ledgerEntry.createMany({ data: parsed.rows.map((r, position) => ({ clientId, position, ...r })) }),
  ]);
  await record(session, "MONEY", `Imported a ledger for ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
  const debit = parsed.rows.reduce((t, r) => t + r.debit, 0);
  const credit = parsed.rows.reduce((t, r) => t + r.credit, 0);
  return { ok: true, message: `Imported ${parsed.rows.length} entries (debit ${rupees(debit)}, credit ${rupees(credit)}). ${parsed.skipped} other rows ignored. Check these totals against Tally.` };
}

const PortalUserSchema = { name: field.required(100, "Enter their name."), email: z.string().trim().toLowerCase().email("Enter a valid email.").max(150), password: z.string().min(10, "Use at least 10 characters.").max(200) };

export async function addPortalUser(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm(PortalUserSchema, formData);
  if (!v.ok) return { error: v.error };
  if (await prisma.clientUser.findUnique({ where: { email: v.data.email } })) return { error: "That email already has a client account." };
  await prisma.clientUser.create({ data: { clientId, name: v.data.name, email: v.data.email, passwordHash: await hashPassword(v.data.password) } });
  await record(session, "SECURITY", `Created a client portal account for ${v.data.email}`);
  refresh(clientId);
  return { ok: true, message: "Account created. Send them the portal address and password separately. They must change it at first sign-in." };
}

export async function resetPortalPassword(clientId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm({ userId: field.required(40, "Choose an account."), password: PortalUserSchema.password }, formData);
  if (!v.ok) return { error: v.error };
  const result = await prisma.clientUser.updateMany({
    where: { id: v.data.userId, clientId },
    data: { passwordHash: await hashPassword(v.data.password), mustChangePassword: true, sessionVersion: { increment: 1 } },
  });
  await record(session, "SECURITY", `Reset a client portal password for ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
  return result.count ? { ok: true, message: "Password reset." } : { error: "Account not found." };
}

export async function setPortalUserActive(clientId: string, userId: string, active: boolean) {
  const session = await requireModule("finance");
  if (!(await allowed(clientId))) return;
  await prisma.clientUser.updateMany({ where: { id: userId, clientId }, data: { active, sessionVersion: { increment: 1 } } });
  await record(session, "SECURITY", `Switched a client portal account ${active ? "on" : "off"} for ${(await prisma.client.findUniqueOrThrow({ where: { id: clientId }, select: { name: true } })).name}`);
  refresh(clientId);
}
