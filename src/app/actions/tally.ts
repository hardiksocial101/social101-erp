"use server";

// Linking clients to Tally ledgers, importing, and checking invoices before clients see them.
// Admins and accountants only.
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { field, readForm } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { applyTally, hashKey } from "@/lib/tally-sync";
import { decodeTally, readTally } from "@/lib/tally-xml";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const NEW = "New from Tally";
const GONE = "No longer in Tally";

function refresh() {
  revalidatePath("/tally");
  revalidatePath("/clients", "layout");
  revalidatePath("/portal", "layout");
}

export async function uploadTally(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose the XML file exported from Tally." };
  if (file.size > 4 * 1024 * 1024) return { error: "The file must be 4 MB or smaller. Export a shorter period." };
  const data = readTally(decodeTally(new Uint8Array(await file.arrayBuffer())));
  if ("error" in data) return { error: data.error };
  if (!data.vouchers.length) return { error: "That file holds no vouchers. Export the Day Book as XML." };
  const dates = data.vouchers.map((v) => v.date.getTime());
  const message = await applyTally(data, { from: new Date(Math.min(...dates)), to: new Date(Math.max(...dates)) }, false);
  await record(session, "MONEY", "Imported a file from Tally");
  refresh();
  return { ok: true, message };
}

export async function linkLedgers(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("finance");
  const clients = await prisma.client.findMany({ select: { id: true, name: true, tallyLedger: true } });
  const wanted = clients.map((c) => ({ ...c, next: formData.has(`ledger_${c.id}`) ? String(formData.get(`ledger_${c.id}`)).trim().slice(0, 150) || null : c.tallyLedger }));
  const used = new Map<string, string>();
  for (const c of wanted) {
    if (!c.next) continue;
    const key = c.next.toLowerCase();
    if (used.has(key)) return { error: `${used.get(key)} and ${c.name} can't share the ledger “${c.next}”.` };
    used.set(key, c.name);
  }
  const changed = wanted.filter((c) => c.next !== c.tallyLedger);
  for (const c of changed) {
    await prisma.$transaction(async (tx) => {
      await tx.client.update({ where: { id: c.id }, data: { tallyLedger: c.next } });
      if (!c.tallyLedger) return;
      // What came from the old ledger may be someone else's: it must not stay in front of this client.
      await tx.ledgerEntry.deleteMany({ where: { clientId: c.id, tallyId: { not: null } } });
      await tx.clientPayment.deleteMany({ where: { tallyId: { not: null }, invoice: { clientId: c.id } } });
      await tx.clientInvoice.deleteMany({ where: { clientId: c.id, tallyId: { not: null }, tallyNote: NEW, payments: { none: {} } } });
      await tx.clientInvoice.updateMany({ where: { clientId: c.id, tallyId: { not: null } }, data: { awaitingReview: true, tallyNote: GONE } });
    });
  }
  if (changed.length) await record(session, "SETTINGS", `Changed ${changed.length} Tally ledger links`);
  refresh();
  return { ok: true, message: changed.length ? `${changed.length} ${changed.length === 1 ? "link" : "links"} saved. Sync or upload to bring the data in.` : "Nothing changed." };
}

export async function publishInvoice(invoiceId: string, formData: FormData) {
  const session = await requireModule("finance");
  const invoice = await prisma.clientInvoice.findUnique({ where: { id: invoiceId } });
  if (!invoice?.awaitingReview) return;
  const due = String(formData.get("dueDate") ?? "");
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(new Date(due).getTime()) ? new Date(due) : invoice.dueDate;
  // Keeping one that Tally no longer has makes it an ordinary invoice, so it isn't flagged again.
  await prisma.clientInvoice.update({ where: { id: invoiceId }, data: { awaitingReview: false, dueDate, ...(invoice.tallyNote === GONE && { tallyId: null }), tallyNote: null } });
  await record(session, "MONEY", `Showed invoice ${invoice.number} to the client`);
  refresh();
}

export async function publishAllNew() {
  const session = await requireModule("finance");
  await prisma.clientInvoice.updateMany({ where: { awaitingReview: true, tallyNote: NEW }, data: { awaitingReview: false, tallyNote: null } });
  await record(session, "MONEY", "Showed all new Tally invoices to clients");
  refresh();
}

/** Only for invoices Tally has dropped, and never one with money recorded here by hand. */
export async function discardInvoice(invoiceId: string) {
  await requireModule("finance");
  await prisma.clientInvoice.deleteMany({ where: { id: invoiceId, tallyNote: GONE, payments: { none: { tallyId: null } } } });
  refresh();
}

export async function saveTallySettings(_s: State, formData: FormData): Promise<State> {
  await requireModule("finance");
  const v = readForm({ company: field.text(150), from: field.optionalDate }, formData);
  if (!v.ok) return { error: v.error };
  await getSettings();
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { tallyCompany: v.data.company || null, tallyFrom: v.data.from ? new Date(v.data.from) : null } });
  refresh();
  return { ok: true, message: "Saved." };
}

/** The key is shown once, here. Making a new one stops the old one working. */
export async function createTallyKey(): Promise<{ key?: string } | undefined> {
  const session = await requireModule("finance");
  await requireRole(["ADMIN"]);
  const key = randomBytes(32).toString("base64url");
  await getSettings();
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { tallyKeyHash: hashKey(key), tallyKeyAt: new Date() } });
  await record(session, "SETTINGS", "Created a Tally connector key", { alert: true });
  revalidatePath("/tally");
  return { key };
}

export async function revokeTallyKey() {
  const session = await requireModule("finance");
  await requireRole(["ADMIN"]);
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { tallyKeyHash: null, tallyKeyAt: null } });
  await record(session, "SETTINGS", "Switched the Tally connector off");
  revalidatePath("/tally");
}
