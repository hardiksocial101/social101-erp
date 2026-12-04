import { PrismaClient } from "@/generated/prisma/client";
import { createDbAdapter } from "@/lib/db-adapter";
import { figure, openBytes, openText } from "@/lib/vault-core";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/** The database as it is stored, encrypted fields included. Only the encryption routine uses this. */
export const rawPrisma = globalForPrisma.prisma ?? new PrismaClient({ adapter: createDbAdapter() });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = rawPrisma;
}

type Pay = { sealed: string | null };
const salary = <K extends "basic" | "hra" | "ctc" | "allowances" | "deductions">(name: K) => ({
  needs: { [name]: true, sealed: true } as { sealed: true } & Record<K, true>,
  compute: (row: Pay & { basic: number; hra: number; ctc: number; allowances: string; deductions: string }) => figure(row, name),
});
const slip = <K extends "grossPay" | "deductions" | "netPay" | "bonus" | "tds" | "otherDeduction" | "breakdown">(name: K) => ({
  needs: { [name]: true, sealed: true } as { sealed: true } & Record<K, true>,
  compute: (row: Pay & { grossPay: number; deductions: number; netPay: number; bonus: number; tds: number; otherDeduction: number; breakdown: string }) => figure(row, name),
});
const text = (value: string | null) => (value === null ? null : openText(value));
const file = (value: Uint8Array | null) => (value === null ? null : openBytes(value));

// Encrypted fields are decrypted here, as they are read, so the rest of the app sees ordinary values.
export const prisma = rawPrisma.$extends({
  result: {
    salaryStructure: { basic: salary("basic"), hra: salary("hra"), ctc: salary("ctc"), allowances: salary("allowances"), deductions: salary("deductions") },
    payslip: { grossPay: slip("grossPay"), deductions: slip("deductions"), netPay: slip("netPay"), bonus: slip("bonus"), tds: slip("tds"), otherDeduction: slip("otherDeduction"), breakdown: slip("breakdown") },
    documentIssue: { renderedBody: { needs: { renderedBody: true }, compute: (r) => text(r.renderedBody) } },
    vendorRequest: { payDetails: { needs: { payDetails: true }, compute: (r) => text(r.payDetails) }, fileData: { needs: { fileData: true }, compute: (r) => file(r.fileData) } },
    document: { fileData: { needs: { fileData: true }, compute: (r) => file(r.fileData) } },
    candidate: { resumeData: { needs: { resumeData: true }, compute: (r) => file(r.resumeData) } },
    reimbursement: { receiptData: { needs: { receiptData: true }, compute: (r) => file(r.receiptData) } },
    cashEntry: { fileData: { needs: { fileData: true }, compute: (r) => file(r.fileData) } },
    clientInvoice: { fileData: { needs: { fileData: true }, compute: (r) => file(r.fileData) } },
  },
});
