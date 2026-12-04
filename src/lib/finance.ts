import "server-only";

import { PAY_MODE_OPTIONS } from "@/components/finance/modes";
import { dateOnly } from "@/lib/date";
import { isFinanceRole } from "@/lib/modules";
import { notify } from "@/lib/notify";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

export const MODE_LABEL: Record<string, string> = Object.fromEntries(PAY_MODE_OPTIONS);
export const CASH_CATEGORIES = {
  IN: ["Opening balance", "Client payment", "Withdrawn from bank", "Refund received", "Other income"],
  OUT: ["Vendor payment", "Office expense", "Travel", "Food", "Salary advance", "Deposited in bank", "Other"],
} as const;
export const VENDOR_STATUS: Record<string, string> = { PENDING: "Waiting", APPROVED: "Approved, to be paid", PAID: "Paid", REJECTED: "Declined", DONE: "Done" };

/** Money belongs to admins and accountants, and to nobody else. */
export function isFinance(session: Pick<SessionPayload, "role">) {
  return isFinanceRole(session.role);
}

export async function financeIds() {
  return (await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: { in: ["ADMIN", "ACCOUNTANT"] } } }, select: { id: true } })).map((p) => p.id);
}

/** Who a vendor request goes to. With no accountant named, the CEO gets it. */
export async function vendorRecipients(audience: string) {
  const active = { status: { not: "EXITED" } };
  const [accountants, admins] = await Promise.all([
    prisma.employee.findMany({ where: { ...active, user: { role: "ACCOUNTANT" } }, select: { id: true } }),
    prisma.employee.findMany({ where: { ...active, user: { role: "ADMIN" } }, select: { id: true } }),
  ]);
  const wanted = [...(audience !== "CEO" ? accountants : []), ...(audience !== "ACCOUNTANT" || !accountants.length ? admins : [])];
  return [...new Set(wanted.map((p) => p.id))];
}

/** Tells the accountant or CEO, once, about each open vendor item that has reached its date. */
export async function sendVendorDueAlerts() {
  const due = await prisma.vendorRequest.findMany({ where: { status: { in: ["PENDING", "APPROVED"] }, dueDate: { lte: dateOnly() }, dueAlertAt: null }, take: 20 });
  for (const r of due) {
    const claim = await prisma.vendorRequest.updateMany({ where: { id: r.id, dueAlertAt: null }, data: { dueAlertAt: new Date() } });
    if (!claim.count) continue;
    await notify(await vendorRecipients(r.audience), { type: "VENDOR_DUE", title: `Vendor due: ${r.vendorName}${r.amount ? ` ${rupees(r.amount)}` : ""}`, body: r.purpose.slice(0, 200), link: "/payments" });
  }
}
