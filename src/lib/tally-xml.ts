// Reading TallyPrime's XML and writing the two requests the connector sends it. Pure functions.
//
// In Tally's XML a negative amount is a debit and a positive one a credit.

export type TallyBill = { name: string; type: string; amount: number; creditPeriod: string | null };
export type TallyEntry = { ledger: string; amount: number; bills: TallyBill[] };
export type TallyVoucher = { id: string; date: Date; type: string; number: string; cancelled: boolean; entries: TallyEntry[] };
export type TallyLedger = { name: string; parent: string; opening: number };
export type TallyData = { vouchers: TallyVoucher[]; ledgers: TallyLedger[] };

type Node = { tag: string; attrs: Record<string, string>; children: Node[]; text: string };

/** Tally saves exports as UTF-16 as often as UTF-8. */
export function decodeTally(bytes: Uint8Array) {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : bytes[1] === 0 ? "utf-16le" : null;
  return new TextDecoder(utf16 ?? "utf-8").decode(bytes);
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescape(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, code: string) => {
    if (code[0] !== "#") return NAMED[code.toLowerCase()] ?? whole;
    const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    // Tally writes control characters such as &#4; in front of its built-in names.
    return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}

/** A forgiving reader: Tally's files are not always strictly valid XML, so unmatched tags are skipped. */
function parseXml(xml: string) {
  const root: Node = { tag: "", attrs: {}, children: [], text: "" };
  const open: Node[] = [root];
  for (const [token, cdata] of xml.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<[^>]*>|[^<]+/g)) {
    const here = open[open.length - 1];
    if (cdata !== undefined) here.text += cdata;
    else if (token.startsWith("<!--") || token.startsWith("<?") || token.startsWith("<!")) continue;
    else if (token.startsWith("</")) {
      const tag = token.slice(2, -1).trim().toUpperCase();
      const at = open.findLastIndex((n) => n.tag === tag);
      if (at > 0) open.length = at;
    } else if (token.startsWith("<")) {
      const closed = token.endsWith("/>");
      const inner = token.slice(1, closed ? -2 : -1);
      const tag = (/^[^\s/]+/.exec(inner)?.[0] ?? "").toUpperCase();
      const attrs: Record<string, string> = {};
      for (const [, key, value] of inner.matchAll(/([\w.:-]+)\s*=\s*"([^"]*)"/g)) attrs[key.toUpperCase()] = unescape(value);
      const node: Node = { tag, attrs, children: [], text: "" };
      here.children.push(node);
      if (!closed && open.length < 60) open.push(node);
    } else here.text += unescape(token);
  }
  return root;
}

function* walk(node: Node): Generator<Node> {
  for (const child of node.children) {
    yield child;
    yield* walk(child);
  }
}

const child = (node: Node, tag: string) => node.children.find((c) => c.tag === tag);
const value = (node: Node, tag: string) => child(node, tag)?.text.trim() ?? "";

/** "-11800.00", "1,180.50 Dr" or "$ 100 @ 83/$ = -8300.00": the figure in rupees, keeping its sign. */
export function tallyAmount(text: string) {
  const last = text.split("=").pop()!.replace(/[,₹\s]/g, "");
  const match = /-?\d+(\.\d+)?/.exec(last);
  if (!match) return 0;
  const n = Number(match[0]);
  return /dr$/i.test(last) ? -Math.abs(n) : n;
}

export function tallyDate(text: string) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.getUTCMonth() === Number(m[2]) - 1 ? date : null;
}

function readEntry(node: Node): TallyEntry {
  return {
    ledger: value(node, "LEDGERNAME"),
    amount: tallyAmount(value(node, "AMOUNT")),
    bills: node.children
      .filter((c) => c.tag === "BILLALLOCATIONS.LIST" && value(c, "NAME"))
      .map((c) => ({ name: value(c, "NAME"), type: value(c, "BILLTYPE"), amount: tallyAmount(value(c, "AMOUNT")), creditPeriod: value(c, "BILLCREDITPERIOD") || null })),
  };
}

/** Vouchers and ledgers from either an export saved in Tally or a reply to the connector. */
export function readTally(xml: string): TallyData | { error: string } {
  const root = parseXml(xml);
  const vouchers: TallyVoucher[] = [];
  const ledgers: TallyLedger[] = [];
  let problem = "";
  for (const node of walk(root)) {
    if (node.tag === "LINEERROR") problem = node.text.trim();
    if (node.tag === "LEDGER" && (node.attrs.NAME || value(node, "NAME"))) {
      ledgers.push({ name: (node.attrs.NAME || value(node, "NAME")).trim(), parent: value(node, "PARENT"), opening: tallyAmount(value(node, "OPENINGBALANCE")) });
    }
    if (node.tag !== "VOUCHER") continue;
    const date = tallyDate(value(node, "DATE"));
    // Item invoices list their ledgers under one name, other vouchers under another.
    const lists = node.children.filter((c) => c.tag === "ALLLEDGERENTRIES.LIST");
    const entries = (lists.length ? lists : node.children.filter((c) => c.tag === "LEDGERENTRIES.LIST")).map(readEntry).filter((e) => e.ledger);
    if (!date || !entries.length) continue;
    const number = value(node, "VOUCHERNUMBER");
    const type = value(node, "VOUCHERTYPENAME") || node.attrs.VCHTYPE || "";
    vouchers.push({
      id: value(node, "GUID") || node.attrs.REMOTEID || `${type}:${number}:${date.toISOString().slice(0, 10)}`,
      date,
      type,
      number,
      // Optional vouchers are drafts: Tally leaves them out of the books.
      cancelled: value(node, "ISCANCELLED") === "Yes" || value(node, "ISOPTIONAL") === "Yes" || value(node, "ISDELETED") === "Yes",
      entries,
    });
  }
  if (!vouchers.length && !ledgers.length) return { error: problem ? `Tally said: ${problem.slice(0, 200)}` : "No vouchers or ledgers found in that XML." };
  return { vouchers, ledgers };
}

const escape = (text: string) => text.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
const compact = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

function collection(name: string, type: string, fetch: string, from: Date, to: Date, company: string | null) {
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>${name}</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVFROMDATE TYPE="Date">${compact(from)}</SVFROMDATE><SVTODATE TYPE="Date">${compact(to)}</SVTODATE>${company ? `<SVCURRENTCOMPANY>${escape(company)}</SVCURRENTCOMPANY>` : ""}</STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="${name}" ISMODIFY="No"><TYPE>${type}</TYPE><FETCH>${fetch}</FETCH></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
}

/** What the connector asks Tally for. Both only read. */
export function tallyRequests(from: Date, to: Date, company: string | null) {
  return [
    { kind: "ledgers", xml: collection("S101Ledgers", "Ledger", "Name, Parent, OpeningBalance", from, to, company) },
    { kind: "vouchers", xml: collection("S101Vouchers", "Voucher", "Date, Guid, VoucherTypeName, VoucherNumber, IsCancelled, IsOptional, AllLedgerEntries.*, LedgerEntries.*", from, to, company) },
  ];
}
