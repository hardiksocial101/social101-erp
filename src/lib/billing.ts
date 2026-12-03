// Invoice status and reading a ledger exported from Tally. Pure functions.
export function invoiceState(amount: number, paid: number, dueDate: Date, today: Date) {
  if (paid >= amount - 0.5) return "Paid";
  if (dueDate < today) return "Overdue";
  return paid > 0 ? "Part paid" : "Due";
}

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const clean = text.replace(/^﻿/, "");
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Accepts 1-Apr-26, 01-04-2026, 1/4/2026 (day first) and 2026-04-01. */
export function parseLedgerDate(value: string) {
  let y: number, m: number, d: number;
  let match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = value.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{2}|\d{4})$/))) {
    [y, m, d] = [Number(match[3]), MONTHS.indexOf(match[2].toLowerCase()) + 1, Number(match[1])];
  } else if ((match = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/))) {
    [y, m, d] = [Number(match[3]), Number(match[2]), Number(match[1])];
  } else return null;
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

const amount = (value: string | undefined) => {
  const n = Number((value ?? "").replace(/[,₹\s]/g, "").replace(/(Dr|Cr)$/i, ""));
  return Number.isFinite(n) ? Math.abs(n) : 0;
};

export type LedgerRow = { date: Date; particulars: string; voucherType: string | null; voucherNo: string | null; debit: number; credit: number };

export function parseLedger(text: string): { rows: LedgerRow[]; skipped: number } | { error: string } {
  const table = parseCsv(text);
  const headerAt = table.findIndex((r) => {
    const lower = r.map((c) => c.toLowerCase());
    return lower.includes("date") && lower.some((c) => c.startsWith("debit")) && lower.some((c) => c.startsWith("credit"));
  });
  if (headerAt < 0) return { error: "Couldn't find a header row with Date, Debit and Credit. Export the ledger and save it as CSV." };

  const header = table[headerAt].map((c) => c.toLowerCase());
  const at = (test: (c: string) => boolean) => header.findIndex(test);
  const date = at((c) => c === "date");
  const particulars = at((c) => c.startsWith("particular"));
  const type = at((c) => /^(vch|voucher) ?type$/.test(c));
  const number = at((c) => /^(vch|voucher) ?(no\.?|number)$/.test(c));
  const debit = at((c) => c.startsWith("debit"));
  const credit = at((c) => c.startsWith("credit"));

  const rows: LedgerRow[] = [];
  let skipped = 0;
  for (const r of table.slice(headerAt + 1)) {
    const when = parseLedgerDate(r[date] ?? "");
    const dr = amount(r[debit]);
    const cr = amount(r[credit]);
    if (!when || (dr === 0 && cr === 0)) {
      if (r.some(Boolean)) skipped++;
      continue;
    }
    // Tally often splits "To" / "By" and the account name across neighbouring columns.
    const end = [type, number, debit].find((i) => i > particulars) ?? particulars + 1;
    const words = particulars >= 0 ? r.slice(particulars, end).filter(Boolean).join(" ") : "";
    rows.push({ date: when, particulars: words.slice(0, 500), voucherType: r[type]?.slice(0, 100) || null, voucherNo: r[number]?.slice(0, 100) || null, debit: dr, credit: cr });
  }
  if (rows.length === 0) return { error: "No ledger entries were found under the header row." };
  if (rows.length > 5000) return { error: "That file has more than 5,000 entries. Export a shorter period." };
  return { rows, skipped };
}
