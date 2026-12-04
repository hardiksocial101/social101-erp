import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { dateOnly } from "@/lib/date";
import { financeIds } from "@/lib/finance";
import { notify } from "@/lib/notify";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import type { TallyData, TallyVoucher } from "@/lib/tally-xml";

export const DEFAULT_CREDIT_DAYS = 15;
const DAY = 86_400_000;

const same = (a: string) => a.trim().toLowerCase();

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Whether this is the key the connector was given. */
export async function validTallyKey(header: string | null) {
  const key = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const stored = (await getSettings()).tallyKeyHash;
  if (!key || !stored) return false;
  return timingSafeEqual(Buffer.from(hashKey(key)), Buffer.from(stored));
}

/** From the chosen date, or the start of the current financial year, up to today. */
export async function syncRange() {
  const settings = await getSettings();
  const today = dateOnly();
  const startMonth = settings.fiscalYearStart - 1;
  const year = today.getUTCMonth() >= startMonth ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  return { from: settings.tallyFrom ?? new Date(Date.UTC(year, startMonth, 1)), to: today, company: settings.tallyCompany };
}

function dueDate(date: Date, creditPeriod: string | null) {
  const days = /^(\d{1,3})\s*days?$/i.exec(creditPeriod ?? "");
  return new Date(date.getTime() + (days ? Number(days[1]) : DEFAULT_CREDIT_DAYS) * DAY);
}

type Found = { number: string; amount: number; date: Date; due: Date; voucherId: string };
type Paid = { ref: string; amount: number; date: Date; reference: string; voucherId: string };

/** Everything one client's ledger shows in these vouchers. */
function readClient(ledgerName: string, vouchers: TallyVoucher[]) {
  const wanted = same(ledgerName);
  const rows: { date: Date; particulars: string; voucherType: string | null; voucherNo: string | null; debit: number; credit: number; tallyId: string }[] = [];
  const invoices = new Map<string, Found>();
  const payments: Paid[] = [];
  let unreferenced = 0;
  for (const v of [...vouchers].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    if (v.cancelled) continue;
    const mine = v.entries.filter((e) => same(e.ledger) === wanted);
    if (!mine.length) continue;
    const amount = mine.reduce((t, e) => t + e.amount, 0);
    const other = v.entries.find((e) => same(e.ledger) !== wanted)?.ledger ?? v.type;
    rows.push({ date: v.date, particulars: other.slice(0, 180), voucherType: v.type || null, voucherNo: v.number || null, debit: amount < 0 ? -amount : 0, credit: amount > 0 ? amount : 0, tallyId: v.id });
    for (const bill of mine.flatMap((e) => e.bills)) {
      const number = bill.name.slice(0, 60);
      // A new reference the client owes is an invoice; anything set against a reference settles it.
      if (/^new ref$/i.test(bill.type) && bill.amount < 0 && !/payment|receipt|contra/i.test(v.type)) {
        const known = invoices.get(same(number));
        if (known) known.amount += -bill.amount;
        else invoices.set(same(number), { number, amount: -bill.amount, date: v.date, due: dueDate(v.date, bill.creditPeriod), voucherId: v.id });
      } else if (/^agst ref$/i.test(bill.type) && bill.amount > 0) {
        payments.push({ ref: same(number), amount: bill.amount, date: v.date, reference: `${v.type} ${v.number}`.trim().slice(0, 150), voucherId: v.id });
      }
    }
    if (amount > 0 && !mine.some((e) => e.bills.some((b) => /^agst ref$/i.test(b.type)))) unreferenced++;
  }
  return { rows, invoices, payments, unreferenced };
}

/**
 * Brings what Tally holds into the app. Ledgers show to clients at once; a new or changed invoice
 * waits until the accountant has looked at it. `complete` means this is everything between the two
 * dates, so what is no longer there has been removed in Tally.
 */
export async function applyTally(data: TallyData, range: { from: Date; to: Date }, complete: boolean) {
  const clients = await prisma.client.findMany({ where: { tallyLedger: { not: null } }, select: { id: true, name: true, tallyLedger: true } });
  const within = data.vouchers.filter((v) => v.date >= range.from && v.date <= range.to);
  // A reply without a single voucher is far more likely a wrong company or date than an empty year.
  const everything = complete && within.length > 0;
  const cancelled = new Set(within.filter((v) => v.cancelled).map((v) => v.id));
  const totals = { clients: 0, added: 0, changed: 0, gone: 0, payments: 0, unmatched: 0, unreferenced: 0, byHand: 0 };
  const missing: string[] = [];

  for (const client of clients) {
    const ledger = data.ledgers.find((l) => same(l.name) === same(client.tallyLedger!));
    const found = readClient(client.tallyLedger!, within);
    // With the full ledger list in hand, a name that isn't on it is a wrong link: touch nothing.
    if (complete && data.ledgers.length && !ledger) {
      missing.push(`${client.name} (“${client.tallyLedger}”)`);
      continue;
    }
    // This client's vouchers in the file, including cancelled ones: what they said before is replaced.
    const touched = within.filter((v) => v.entries.some((e) => same(e.ledger) === same(client.tallyLedger!)));
    const whole = everything && Boolean(ledger);
    if (!whole && !touched.length) continue;
    totals.clients++;
    totals.unreferenced += found.unreferenced;

    await prisma.$transaction(async (tx) => {
      // The ledger. A complete sync is the whole statement. A file replaces only the vouchers it
      // holds, including the same ones brought in earlier from a spreadsheet.
      const ids = touched.map((v) => v.id);
      await tx.ledgerEntry.deleteMany({
        where: { clientId: client.id, ...(!whole && { OR: [{ tallyId: { in: ids } }, ...touched.filter((v) => v.number).map((v) => ({ tallyId: null, date: v.date, voucherType: v.type, voucherNo: v.number }))] }) },
      });
      const rows = [
        ...(whole && ledger?.opening ? [{ date: range.from, particulars: "Opening balance", voucherType: null, voucherNo: null, debit: ledger.opening < 0 ? -ledger.opening : 0, credit: ledger.opening > 0 ? ledger.opening : 0, tallyId: "opening" }] : []),
        ...found.rows,
      ];
      if (rows.length) await tx.ledgerEntry.createMany({ data: rows.map((r, position) => ({ ...r, position, clientId: client.id })) });

      const existing = await tx.clientInvoice.findMany({ where: { clientId: client.id }, include: { payments: true } });
      const byNumber = new Map(existing.map((i) => [same(i.number), i]));
      for (const [key, inv] of found.invoices) {
        const known = byNumber.get(key);
        if (!known) {
          const month = new Date(Date.UTC(inv.date.getUTCFullYear(), inv.date.getUTCMonth(), 1));
          const made = await tx.clientInvoice.create({
            data: { clientId: client.id, number: inv.number, date: inv.date, dueDate: inv.due, amount: inv.amount, periodStart: month, periodEnd: new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)), tallyId: inv.voucherId, awaitingReview: true, tallyNote: "New from Tally" },
            include: { payments: true },
          });
          byNumber.set(key, made);
          totals.added++;
        } else if (known.tallyId) {
          const differs = Math.abs(known.amount - inv.amount) > 0.5 || known.date.getTime() !== inv.date.getTime();
          if (differs) {
            await tx.clientInvoice.update({ where: { id: known.id }, data: { amount: inv.amount, date: inv.date, tallyId: inv.voucherId, awaitingReview: true, tallyNote: `Changed in Tally: was ${rupees(known.amount)}` } });
            totals.changed++;
          }
        } else if (Math.abs(known.amount - inv.amount) <= 0.5 && known.payments.length === 0) {
          // The same invoice, typed in here earlier: it now follows Tally and keeps its PDF.
          await tx.clientInvoice.update({ where: { id: known.id }, data: { tallyId: inv.voucherId } });
          known.tallyId = inv.voucherId;
        } else totals.byHand++;
      }

      // Invoices that were deleted or cancelled in Tally.
      for (const i of existing) {
        if (!i.tallyId || found.invoices.has(same(i.number))) continue;
        const removed = cancelled.has(i.tallyId) || (everything && i.date >= range.from && i.date <= range.to);
        if (!removed || i.tallyNote === "No longer in Tally") continue;
        await tx.clientInvoice.update({ where: { id: i.id }, data: { awaitingReview: true, tallyNote: "No longer in Tally" } });
        totals.gone++;
      }

      // Receipts are rebuilt, so edits and deletions in Tally carry through.
      const followed = await tx.clientInvoice.findMany({ where: { clientId: client.id, tallyId: { not: null } }, select: { id: true, number: true } });
      await tx.clientPayment.deleteMany({ where: { invoice: { clientId: client.id }, OR: [{ tallyId: { in: ids } }, ...(everything ? [{ tallyId: { not: null }, date: { gte: range.from, lte: range.to } }] : [])] } });
      const target = new Map(followed.map((i) => [same(i.number), i.id]));
      const receipts = found.payments.flatMap((p) => (target.has(p.ref) ? [{ invoiceId: target.get(p.ref)!, date: p.date, amount: p.amount, reference: p.reference, tallyId: p.voucherId }] : []));
      if (receipts.length) await tx.clientPayment.createMany({ data: receipts });
      totals.payments += receipts.length;
      totals.unmatched += found.payments.length - receipts.length;
    }, { timeout: 30_000 });
  }

  const note = [
    complete && !within.length && "Tally sent no vouchers for these dates, so nothing was removed. Check the company and the start date.",
    `${totals.clients} of ${clients.length} linked clients updated.`,
    `${totals.added} new and ${totals.changed} changed invoices to review.`,
    `${totals.payments} receipts matched.`,
    totals.gone && `${totals.gone} invoices are no longer in Tally.`,
    totals.unmatched && `${totals.unmatched} receipts point to invoices not here (older, or entered by hand).`,
    totals.unreferenced && `${totals.unreferenced} credits have no bill reference, so they show in the ledger only.`,
    totals.byHand && `${totals.byHand} invoices were left alone because one with the same number was entered by hand with a different amount or payments.`,
    missing.length && `Not found in Tally: ${missing.slice(0, 10).join(", ")}.`,
    !clients.length && "Link your clients to their Tally ledgers, then sync again.",
  ].filter(Boolean).join(" ");

  // Offered when linking clients. Customers sit under Sundry Debtors, so those are listed if any are.
  const parties = data.ledgers.filter((l) => /debtor/i.test(l.parent));
  const names = (parties.length ? parties : data.ledgers).map((l) => l.name);
  const seen = names.length ? names : [...new Set(within.flatMap((v) => v.entries.filter((e) => e.bills.length).map((e) => e.ledger)))];
  await prisma.companySettings.update({
    where: { id: "singleton" },
    data: { tallySyncedAt: new Date(), tallySyncNote: note, ...(seen.length && { tallyLedgers: JSON.stringify(seen.sort((a, b) => a.localeCompare(b)).slice(0, 3000)) }) },
  });
  if (totals.added + totals.changed + totals.gone > 0) {
    await notify(await financeIds(), { type: "TALLY", title: `Tally: ${totals.added + totals.changed + totals.gone} invoices to review`, body: note.slice(0, 300), link: "/tally" });
  }
  return note;
}
