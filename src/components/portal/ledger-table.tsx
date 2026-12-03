import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";

type Row = { id: string; date: Date; particulars: string; voucherType: string | null; voucherNo: string | null; debit: number; credit: number };

export function LedgerTable({ rows }: { rows: Row[] }) {
  // Debit increases what the client owes; credit reduces it.
  const balances = rows.reduce<number[]>((all, r) => [...all, (all.at(-1) ?? 0) + r.debit - r.credit], []);
  return (
    <div className="max-h-[28rem] overflow-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead><TableHead>Particulars</TableHead><TableHead>Voucher</TableHead><TableHead>Debit</TableHead><TableHead>Credit</TableHead><TableHead>Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={r.id}>
              <TableCell>{formatDate(r.date)}</TableCell>
              <TableCell className="whitespace-normal">{r.particulars || "—"}</TableCell>
              <TableCell className="text-neutral-500">{[r.voucherType, r.voucherNo].filter(Boolean).join(" ") || "—"}</TableCell>
              <TableCell className="tabular-nums">{r.debit ? rupees(r.debit) : ""}</TableCell>
              <TableCell className="tabular-nums">{r.credit ? rupees(r.credit) : ""}</TableCell>
              <TableCell className="font-medium tabular-nums">{rupees(Math.abs(balances[i]))} {balances[i] >= 0 ? "Dr" : "Cr"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
