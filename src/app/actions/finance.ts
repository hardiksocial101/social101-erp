"use server";

// Vendor payment requests and the cash register.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { sniffDocumentType } from "@/lib/documents";
import { CASH_CATEGORIES, isFinance, MODE_LABEL, vendorRecipients } from "@/lib/finance";
import { field, readForm } from "@/lib/forms";
import { sniffImageType } from "@/lib/images";
import { notify } from "@/lib/notify";
import { rupees } from "@/lib/payroll";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { protectBytes, protectText } from "@/lib/vault";

type State = { error?: string; ok?: boolean; message?: string } | undefined;
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const MAX_BILL = 4 * 1024 * 1024;

async function attachment(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { data: {} } as const;
  if (file.size > MAX_BILL) return { error: "The file must be 4 MB or smaller." } as const;
  const fileData = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(fileData) ?? sniffDocumentType(fileData, file.name);
  if (mimeType !== "application/pdf" && !mimeType?.startsWith("image/")) return { error: "Attach a PDF or a photo." } as const;
  return { data: { fileName: file.name.slice(0, 150), mimeType, fileData: await protectBytes(fileData) } } as const;
}

const money = z.coerce.number().positive("Enter an amount.").max(1_000_000_000);

function refresh() {
  revalidatePath("/payments");
  revalidatePath("/cash");
}

export async function createVendorRequest(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("payments");
  const v = readForm(
    {
      kind: z.enum(["PAYMENT", "REMINDER"]),
      vendorName: field.required(150, "Which vendor?"),
      amount: field.text(20),
      dueDate: field.date,
      purpose: field.required(2000, "Say what it's for."),
      payDetails: field.text(500),
      clientId: field.text(40),
      audience: z.enum(["ACCOUNTANT", "CEO", "BOTH"]),
    },
    formData
  );
  if (!v.ok) return { error: v.error };
  const amount = v.data.amount ? money.safeParse(v.data.amount) : null;
  if (amount && !amount.success) return { error: "Enter a valid amount." };
  if (v.data.kind === "PAYMENT" && !amount) return { error: "Enter the amount to pay." };
  const bill = await attachment(formData);
  if ("error" in bill) return { error: bill.error };
  const clientId = (await workClients(session, { billing: true })).some((c) => c.id === v.data.clientId) ? v.data.clientId : null;

  const request = await prisma.vendorRequest.create({
    data: {
      kind: v.data.kind,
      vendorName: v.data.vendorName,
      amount: amount?.data ?? null,
      dueDate: new Date(v.data.dueDate),
      purpose: v.data.purpose,
      payDetails: await protectText(v.data.payDetails || null),
      clientId,
      audience: v.data.audience,
      requestedById: session.employeeId,
      ...bill.data,
    },
  });
  await notify(await vendorRecipients(request.audience), {
    type: "VENDOR_REQUEST",
    title: `${session.name} ${request.kind === "PAYMENT" ? `asks to pay ${request.vendorName} ${rupees(request.amount!)}` : `set a reminder about ${request.vendorName}`}`,
    body: `Due ${formatDate(request.dueDate)}. ${request.purpose.slice(0, 200)}`,
    link: "/payments",
  }, session.employeeId);
  refresh();
  return { ok: true, message: "Sent." };
}

/** A request the signed-in accountant or admin may act on. People can't decide their own, apart from admins. */
async function actionable(id: string) {
  const session = await verifySession();
  if (!isFinance(session)) return { error: "Only the accountant or CEO can do that." } as const;
  const request = await prisma.vendorRequest.findUnique({ where: { id } });
  if (!request || !["PENDING", "APPROVED"].includes(request.status)) return { error: "This has already been dealt with." } as const;
  if (request.requestedById === session.employeeId && session.role !== "ADMIN") return { error: "Someone else has to act on your own request." } as const;
  return { session, request } as const;
}

export async function decideVendorRequest(id: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  const found = await actionable(id);
  if ("error" in found) return { error: found.error };
  const { session, request } = found;
  const decision = String(formData.get("decision"));
  const status = decision === "approve" && request.kind === "PAYMENT" && request.status === "PENDING" ? "APPROVED" : decision === "reject" ? "REJECTED" : decision === "done" && request.kind === "REMINDER" ? "DONE" : null;
  if (!status) return { error: "Unknown action." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  if (status === "REJECTED" && !note) return { error: "Say why you're declining it." };
  const done = await prisma.vendorRequest.updateMany({ where: { id, status: request.status }, data: { status, decisionNote: note || null, decidedById: session.employeeId, decidedAt: new Date() } });
  if (!done.count) return { error: "This changed while you were looking at it." };
  await record(session, "MONEY", `${status === "APPROVED" ? "Approved" : status === "REJECTED" ? "Declined" : "Closed"} the vendor request from ${request.vendorName}`);
  await notify([request.requestedById], { type: "VENDOR_DECIDED", title: `${request.vendorName}: ${status === "APPROVED" ? "approved for payment" : status === "REJECTED" ? "declined" : "marked done"}`, body: note || session.name, link: "/payments" }, session.employeeId);
  refresh();
  return { ok: true };
}

async function nextVoucher(tx: Tx) {
  return ((await tx.cashEntry.aggregate({ _max: { number: true } }))._max.number ?? 0) + 1;
}

export async function payVendorRequest(id: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  const found = await actionable(id);
  if ("error" in found) return { error: found.error };
  const { session, request } = found;
  if (request.kind !== "PAYMENT" || !request.amount) return { error: "There's no amount to pay on this one." };
  const v = readForm({ paidMode: z.enum(["BANK", "UPI", "CHEQUE", "CASH"]), paidReference: field.text(150), paidOn: field.date }, formData);
  if (!v.ok) return { error: v.error };
  const paidAt = new Date(v.data.paidOn);
  if (paidAt > dateOnly()) return { error: "The payment date can't be in the future." };
  try {
    await prisma.$transaction(
      async (tx) => {
        const done = await tx.vendorRequest.updateMany({
          where: { id, status: request.status },
          data: { status: "PAID", paidAt, paidMode: v.data.paidMode, paidReference: v.data.paidReference || null, decidedById: session.employeeId, decidedAt: new Date() },
        });
        if (!done.count) throw new Error("changed");
        // Cash paid out is entered in the register at the same time.
        if (v.data.paidMode === "CASH") {
          await tx.cashEntry.create({
            data: { number: await nextVoucher(tx), date: paidAt, direction: "OUT", amount: request.amount!, party: request.vendorName, category: "Vendor payment", description: request.purpose, clientId: request.clientId, createdById: session.employeeId, vendorRequestId: id },
          });
        }
      },
      { isolationLevel: "Serializable" }
    );
  } catch (error) {
    console.error("Vendor payment not saved:", error instanceof Error ? error.message : error);
    return { error: "That didn't save. Reload and try again." };
  }
  await notify([request.requestedById], { type: "VENDOR_PAID", title: `${request.vendorName} paid: ${rupees(request.amount)}`, body: MODE_LABEL[v.data.paidMode], link: "/payments" }, session.employeeId);
  await record(session, "MONEY", `Paid ${request.vendorName} ${rupees(request.amount)}`);
  refresh();
  return { ok: true };
}

export async function nudgeVendorRequest(id: string) {
  const session = await requireModule("payments");
  const claim = await prisma.vendorRequest.updateMany({
    where: { id, requestedById: session.employeeId, status: { in: ["PENDING", "APPROVED"] }, OR: [{ lastNudgeAt: null }, { lastNudgeAt: { lt: new Date(Date.now() - 12 * 3600_000) } }] },
    data: { lastNudgeAt: new Date() },
  });
  if (!claim.count) return;
  const r = await prisma.vendorRequest.findUniqueOrThrow({ where: { id } });
  await notify(await vendorRecipients(r.audience), { type: "VENDOR_NUDGE", title: `Reminder from ${session.name}: ${r.vendorName}${r.amount ? ` ${rupees(r.amount)}` : ""}`, body: `Due ${formatDate(r.dueDate)}`, link: "/payments" }, session.employeeId);
  revalidatePath("/payments");
}

export async function withdrawVendorRequest(id: string) {
  const session = await requireModule("payments");
  await prisma.vendorRequest.deleteMany({ where: { id, requestedById: session.employeeId, status: "PENDING" } });
  revalidatePath("/payments");
}

export async function addCashEntry(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!isFinance(session)) return { error: "Only the accountant or CEO can record cash." };
  const v = readForm(
    { entry: field.required(80, "Choose what it was."), date: field.date, amount: field.required(20, "Enter an amount."), party: field.required(150, "Who was it from or to?"), description: field.text(2000), clientId: field.text(40) },
    formData
  );
  if (!v.ok) return { error: v.error };
  const amount = money.safeParse(v.data.amount);
  if (!amount.success) return { error: "Enter a valid amount." };
  // The choice carries both the direction and the category, so they can't contradict each other.
  const [direction, category] = v.data.entry.split("|");
  if ((direction !== "IN" && direction !== "OUT") || !(CASH_CATEGORIES[direction] as readonly string[]).includes(category)) return { error: "Choose what it was." };
  const date = new Date(v.data.date);
  if (date > dateOnly()) return { error: "Cash can't be recorded for a future date." };
  const receipt = await attachment(formData);
  if ("error" in receipt) return { error: receipt.error };
  const client = v.data.clientId ? await prisma.client.findUnique({ where: { id: v.data.clientId } }) : null;
  let number = 0;
  try {
    await prisma.$transaction(
      async (tx) => {
        number = await nextVoucher(tx);
        await tx.cashEntry.create({
          data: { number, date, direction, amount: Math.round(amount.data * 100) / 100, party: v.data.party, category, description: v.data.description || null, clientId: client?.id ?? null, createdById: session.employeeId, ...receipt.data },
        });
      },
      { isolationLevel: "Serializable" }
    );
  } catch (error) {
    console.error("Cash entry not saved:", error instanceof Error ? error.message : error);
    return { error: "That didn't save. Please try again." };
  }
  await record(session, "MONEY", `Recorded cash voucher ${number}: ${direction === "IN" ? "in" : "out"} ${rupees(amount.data)}`);
  refresh();
  return { ok: true, message: `Recorded as voucher ${number}.` };
}

export async function voidCashEntry(id: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  if (!isFinance(session)) return { error: "Only the accountant or CEO can void entries." };
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!reason) return { error: "Say why this entry is being voided." };
  const entry = await prisma.cashEntry.findUnique({ where: { id } });
  if (!entry || entry.voidedAt) return { error: "That entry is already void." };
  await prisma.$transaction(async (tx) => {
    await tx.cashEntry.update({ where: { id }, data: { voidedAt: new Date(), voidedById: session.employeeId, voidReason: reason, vendorRequestId: null } });
    // The vendor it paid goes back to being unpaid.
    if (entry.vendorRequestId) await tx.vendorRequest.updateMany({ where: { id: entry.vendorRequestId, status: "PAID" }, data: { status: "APPROVED", paidAt: null, paidMode: null, paidReference: null } });
  });
  await record(session, "DELETED", `Voided cash voucher ${entry.number}`);
  refresh();
  return { ok: true };
}
