import "server-only";

import { rawPrisma } from "@/lib/prisma";
import { openSecret } from "@/lib/vault";
import { configuredKeys, currentKey, encryptBytes, encryptText, fileKeyId, openBytes, openText, textKeyId, type DataKey } from "@/lib/vault-core";

// Switching encryption on, and moving to a new key. Every protected value is listed here once, each
// able to say whether it is already under a given key and to rewrite itself under it.

type Item = { current: (key: DataKey) => boolean; check: () => void; rewrite: (key: DataKey) => Promise<unknown> };
type Source = { label: string; ids: () => Promise<string[]>; load: (id: string) => Promise<Item[]> };

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

const secret = (stored: string | null, save: (value: string) => Promise<unknown>): Item[] =>
  stored ? [{ current: (k) => textKeyId(stored) === k.id, check: () => void openSecret(stored), rewrite: (k) => save(encryptText(openSecret(stored), k)) }] : [];

const note = (stored: string | null, save: (value: string) => Promise<unknown>): Item[] =>
  stored ? [{ current: (k) => textKeyId(stored) === k.id, check: () => void openText(stored), rewrite: (k) => save(encryptText(openText(stored), k)) }] : [];

const blob = (stored: Uint8Array | null, save: (value: Uint8Array<ArrayBuffer>) => Promise<unknown>): Item[] =>
  stored ? [{ current: (k) => fileKeyId(stored) === k.id, check: () => void openBytes(stored), rewrite: (k) => save(encryptBytes(openBytes(stored), k)) }] : [];

function pay<F extends object>(stored: string | null, columns: F, empty: F, save: (data: F & { sealed: string }) => Promise<unknown>): Item[] {
  const figures = () => (stored ? (JSON.parse(openText(stored)) as F) : columns);
  return [{ current: (k) => stored !== null && textKeyId(stored) === k.id, check: () => void figures(), rewrite: (k) => save({ ...empty, sealed: encryptText(JSON.stringify(figures()), k) }) }];
}

const db = rawPrisma;

const SOURCES: Source[] = [
  { label: "Saved client logins", ids: async () => ids(await db.clientCredential.findMany({ select: { id: true } })), load: async (id) => { const r = await db.clientCredential.findUniqueOrThrow({ where: { id }, select: { sealed: true } }); return secret(r.sealed, (sealed) => db.clientCredential.update({ where: { id }, data: { sealed } })); } },
  { label: "Authenticator secrets", ids: async () => ids(await db.user.findMany({ where: { OR: [{ totpSecret: { not: null } }, { totpPendingSecret: { not: null } }] }, select: { id: true } })), load: async (id) => { const r = await db.user.findUniqueOrThrow({ where: { id }, select: { totpSecret: true, totpPendingSecret: true } }); return [...secret(r.totpSecret, (totpSecret) => db.user.update({ where: { id }, data: { totpSecret } })), ...secret(r.totpPendingSecret, (totpPendingSecret) => db.user.update({ where: { id }, data: { totpPendingSecret } }))]; } },
  { label: "Salaries", ids: async () => ids(await db.salaryStructure.findMany({ select: { id: true } })), load: async (id) => { const r = await db.salaryStructure.findUniqueOrThrow({ where: { id } }); return pay(r.sealed, { basic: r.basic, hra: r.hra, ctc: r.ctc, allowances: r.allowances, deductions: r.deductions }, { basic: 0, hra: 0, ctc: 0, allowances: "{}", deductions: "{}" }, (data) => db.salaryStructure.update({ where: { id }, data })); } },
  { label: "Payslips", ids: async () => ids(await db.payslip.findMany({ select: { id: true } })), load: async (id) => { const r = await db.payslip.findUniqueOrThrow({ where: { id } }); return pay(r.sealed, { grossPay: r.grossPay, deductions: r.deductions, netPay: r.netPay, bonus: r.bonus, tds: r.tds, otherDeduction: r.otherDeduction, breakdown: r.breakdown }, { grossPay: 0, deductions: 0, netPay: 0, bonus: 0, tds: 0, otherDeduction: 0, breakdown: "" }, (data) => db.payslip.update({ where: { id }, data })); } },
  { label: "Issued letters", ids: async () => ids(await db.documentIssue.findMany({ where: { renderedBody: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.documentIssue.findUniqueOrThrow({ where: { id }, select: { renderedBody: true } }); return note(r.renderedBody, (renderedBody) => db.documentIssue.update({ where: { id }, data: { renderedBody } })); } },
  { label: "Vendor payment details and bills", ids: async () => ids(await db.vendorRequest.findMany({ where: { OR: [{ payDetails: { not: null } }, { fileData: { not: null } }] }, select: { id: true } })), load: async (id) => { const r = await db.vendorRequest.findUniqueOrThrow({ where: { id }, select: { payDetails: true, fileData: true } }); return [...note(r.payDetails, (payDetails) => db.vendorRequest.update({ where: { id }, data: { payDetails } })), ...blob(r.fileData, (fileData) => db.vendorRequest.update({ where: { id }, data: { fileData } }))]; } },
  { label: "HR document files", ids: async () => ids(await db.document.findMany({ where: { fileData: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.document.findUniqueOrThrow({ where: { id }, select: { fileData: true } }); return blob(r.fileData, (fileData) => db.document.update({ where: { id }, data: { fileData } })); } },
  { label: "Resumes", ids: async () => ids(await db.candidate.findMany({ where: { resumeData: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.candidate.findUniqueOrThrow({ where: { id }, select: { resumeData: true } }); return blob(r.resumeData, (resumeData) => db.candidate.update({ where: { id }, data: { resumeData } })); } },
  { label: "Expense receipts", ids: async () => ids(await db.reimbursement.findMany({ where: { receiptData: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.reimbursement.findUniqueOrThrow({ where: { id }, select: { receiptData: true } }); return blob(r.receiptData, (receiptData) => db.reimbursement.update({ where: { id }, data: { receiptData } })); } },
  { label: "Cash vouchers", ids: async () => ids(await db.cashEntry.findMany({ where: { fileData: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.cashEntry.findUniqueOrThrow({ where: { id }, select: { fileData: true } }); return blob(r.fileData, (fileData) => db.cashEntry.update({ where: { id }, data: { fileData } })); } },
  { label: "Invoice files", ids: async () => ids(await db.clientInvoice.findMany({ where: { fileData: { not: null } }, select: { id: true } })), load: async (id) => { const r = await db.clientInvoice.findUniqueOrThrow({ where: { id }, select: { fileData: true } }); return blob(r.fileData, (fileData) => db.clientInvoice.update({ where: { id }, data: { fileData } })); } },
];

/** What is protected so far, and what the hosting settings hold. */
export async function dataKeyStatus() {
  const settings = await db.companySettings.findUnique({ where: { id: "singleton" }, select: { dataKeyId: true, dataKeyAt: true } });
  const inSettings = currentKey();
  const active = configuredKeys().find((k) => k.id === settings?.dataKeyId) ?? null;
  const counts: { label: string; total: number; done: number }[] = [];
  let unreadable = 0;
  for (const source of SOURCES) {
    let total = 0;
    let done = 0;
    for (const id of await source.ids()) {
      for (const item of await source.load(id)) {
        total++;
        if (inSettings && item.current(inSettings)) done++;
        try {
          item.check();
        } catch {
          unreadable++;
        }
      }
    }
    counts.push({ label: source.label, total, done });
  }
  return { keyInSettings: inSettings?.id ?? null, keyGiven: Boolean(process.env.DATA_KEY?.trim()), activeId: settings?.dataKeyId ?? null, activeKnown: Boolean(active), since: settings?.dataKeyAt ?? null, counts, unreadable };
}

/**
 * Puts everything under the key now in DATA_KEY. First every value is opened to prove nothing would
 * be lost; only then is the key switched on and the data rewritten. Safe to run again.
 */
export async function protectEverything() {
  const key = currentKey();
  if (!key) return { error: "Add DATA_KEY to the hosting settings first: 32 random bytes written in base64." };
  for (const source of SOURCES) {
    for (const id of await source.ids()) {
      try {
        for (const item of await source.load(id)) item.check();
      } catch {
        return { error: `Nothing was changed. One of the ${source.label.toLowerCase()} can't be opened with the keys in the hosting settings. Check SESSION_SECRET and DATA_KEY_PREVIOUS haven't changed.` };
      }
    }
  }
  // New records use this key from this moment, so nothing saved meanwhile is missed.
  await db.companySettings.upsert({ where: { id: "singleton" }, update: { dataKeyId: key.id, dataKeyAt: new Date() }, create: { id: "singleton", name: "Social101", dataKeyId: key.id, dataKeyAt: new Date() } });
  let changed = 0;
  for (const source of SOURCES) {
    for (const id of await source.ids()) {
      // One value at a time, reloaded each time, so two on the same row can't overwrite each other.
      for (const item of await source.load(id)) {
        if (item.current(key)) continue;
        await item.rewrite(key);
        changed++;
      }
    }
  }
  return { changed };
}
