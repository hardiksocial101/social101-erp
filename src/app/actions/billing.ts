"use server";

// Retainers, invoices, payments, the imported Tally ledger and client portal accounts. Admins and accountants only.
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { parseLedger } from "@/lib/billing";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { field, readForm } from "@/lib/forms";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const DENIED = "Only the admin or accountant can change billing.";

async function allowed(clientId: string) {
  return Boolean((await clientAccess(await verifySession(), clientId))?.canSeeBilling);
}

const refresh = (clientId: string) => revalidatePath(`/clients/${clientId}/billing`);

const BillingDetails = {
  legalName: field.text(200),
  gstin: field.text(20),
  billingEmail: field.text(150),
  billingAddress: field.text(1000),
  monthlyFee: z.union([z.literal(""), z.coerce.number().min(0).max(100_000_000)]),
  billingTerms: field.text(1000),
};

export async function saveBillingDetails(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm(BillingDetails, formData);
  if (!v.ok) return { error: v.error };
  const { monthlyFee, ...rest } = v.data;
  const blank = Object.fromEntries(Object.entries(rest).map(([k, value]) => [k, value || null]));
  await prisma.client.update({ where: { id: clientId }, data: { ...blank, monthlyFee: monthlyFee === "" ? null : monthlyFee } });
  refresh(clientId);
  return { ok: true, message: "Billing details saved." };
}

export async function addInvoice(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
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
    attachment = { fileName: file.name.slice(0, 150), fileData };
  }
  const { date, dueDate, periodStart, periodEnd, note, ...rest } = v.data;
  await prisma.clientInvoice.create({
    data: { clientId, ...rest, note: note || null, date: new Date(date), dueDate: new Date(dueDate), periodStart: new Date(periodStart), periodEnd: new Date(periodEnd), ...attachment },
  });
  refresh(clientId);
  return { ok: true, message: "Invoice added." };
}

export async function addPayment(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm({ invoiceId: field.required(40, "Choose an invoice."), date: field.date, amount: field.money, reference: field.text(150) }, formData);
  if (!v.ok) return { error: v.error };
  const invoice = await prisma.clientInvoice.findFirst({ where: { id: v.data.invoiceId, clientId }, include: { payments: true } });
  if (!invoice) return { error: "Invoice not found." };
  const outstanding = invoice.amount - invoice.payments.reduce((t, p) => t + p.amount, 0);
  if (v.data.amount <= 0 || v.data.amount > outstanding + 0.5) return { error: `Enter an amount up to ${rupees(outstanding)}.` };
  await prisma.clientPayment.create({ data: { invoiceId: invoice.id, date: new Date(v.data.date), amount: v.data.amount, reference: v.data.reference || null } });
  refresh(clientId);
  return { ok: true, message: "Payment recorded." };
}

export async function removePayment(clientId: string, paymentId: string) {
  await requireModule("finance");
  if (!(await allowed(clientId))) return;
  await prisma.clientPayment.deleteMany({ where: { id: paymentId, invoice: { clientId } } });
  refresh(clientId);
}

export async function removeInvoice(clientId: string, invoiceId: string) {
  await requireModule("finance");
  if (!(await allowed(clientId))) return;
  // An invoice with money recorded against it stays.
  await prisma.clientInvoice.deleteMany({ where: { id: invoiceId, clientId, payments: { none: {} } } });
  refresh(clientId);
}

export async function importLedger(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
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
  refresh(clientId);
  const debit = parsed.rows.reduce((t, r) => t + r.debit, 0);
  const credit = parsed.rows.reduce((t, r) => t + r.credit, 0);
  return { ok: true, message: `Imported ${parsed.rows.length} entries (debit ${rupees(debit)}, credit ${rupees(credit)}). ${parsed.skipped} other rows ignored. Check these totals against Tally.` };
}

const PortalUserSchema = { name: field.required(100, "Enter their name."), email: z.string().trim().toLowerCase().email("Enter a valid email.").max(150), password: z.string().min(10, "Use at least 10 characters.").max(200) };

export async function addPortalUser(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm(PortalUserSchema, formData);
  if (!v.ok) return { error: v.error };
  if (await prisma.clientUser.findUnique({ where: { email: v.data.email } })) return { error: "That email already has a client account." };
  await prisma.clientUser.create({ data: { clientId, name: v.data.name, email: v.data.email, passwordHash: await bcrypt.hash(v.data.password, 10) } });
  refresh(clientId);
  return { ok: true, message: "Account created. Send them the portal address and password separately. They must change it at first sign-in." };
}

export async function resetPortalPassword(clientId: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  if (!(await allowed(clientId))) return { error: DENIED };
  const v = readForm({ userId: field.required(40, "Choose an account."), password: PortalUserSchema.password }, formData);
  if (!v.ok) return { error: v.error };
  const result = await prisma.clientUser.updateMany({
    where: { id: v.data.userId, clientId },
    data: { passwordHash: await bcrypt.hash(v.data.password, 10), mustChangePassword: true, sessionVersion: { increment: 1 } },
  });
  refresh(clientId);
  return result.count ? { ok: true, message: "Password reset." } : { error: "Account not found." };
}

export async function setPortalUserActive(clientId: string, userId: string, active: boolean) {
  await requireModule("finance");
  if (!(await allowed(clientId))) return;
  await prisma.clientUser.updateMany({ where: { id: userId, clientId }, data: { active, sessionVersion: { increment: 1 } } });
  refresh(clientId);
}
