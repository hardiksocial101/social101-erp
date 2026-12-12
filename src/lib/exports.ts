import "server-only";

import { clientScope, taskScope } from "@/lib/client-scope";
import { CLIENT_ROLES, JOB_LABEL, JobRole, SERVICE_LABEL, Service } from "@/lib/agency";
import { allocationSheet, SHORT_ROLE } from "@/lib/allocation";
import { grade, periodRange, scorecards } from "@/lib/appraisal";
import { monthKey, monthRange } from "@/lib/content";
import { canUseLeads } from "@/lib/crm";
import { SOURCE_LABEL, STAGE_LABEL } from "@/lib/crm-shared";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { isFinance, MODE_LABEL, VENDOR_STATUS } from "@/lib/finance";
import { ROLE_LABEL } from "@/lib/modules";
import { monthLabel, type Breakdown } from "@/lib/payroll";
import { canRunPayroll } from "@/lib/payroll-data";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { Role, SessionPayload } from "@/lib/session";

type Who = Pick<SessionPayload, "role" | "employeeId">;
type Params = { from: Date; to: Date; period: string };
type Rows = (string | number)[][];
export type ExportInfo = {
  title: string;
  description: string;
  filter: "range" | "period" | "none";
  allowed: (who: Who) => Promise<boolean> | boolean;
  rows: (who: Who, params: Params) => Promise<Rows>;
};

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
const time = (d: Date | null) => (d ? d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");
const full = (e: { firstName: string; lastName: string } | null | undefined) => (e ? `${e.firstName} ${e.lastName}` : "");
const role = (r: string | null) => (r ? (JOB_LABEL[r as JobRole] ?? r) : "");
const managers = (who: Who) => canManageClients(who.role);
// Accountants need these to bill clients and run payroll.
const managersOrAccounts = (who: Who) => managers(who) || isFinance(who);
const hr = (who: Who) => who.role === "ADMIN" || who.role === "HR";

export const EXPORTS: Record<string, ExportInfo> = {
  team: {
    title: "Team directory",
    description: "Everyone's details, department, team role and joining date.",
    filter: "none",
    allowed: managers,
    rows: async () => {
      const people = await prisma.employee.findMany({ include: { user: true, department: true, manager: true }, orderBy: { employeeCode: "asc" } });
      return [
        ["Code", "Name", "Email", "Phone", "Designation", "Department", "Team role", "Access", "Employment type", "Status", "Joined", "Left", "Manager", "Birthday"],
        ...people.map((e) => [e.employeeCode, full(e), e.user.email, e.phone ?? "", e.designation, e.department?.name ?? "", role(e.jobRole), ROLE_LABEL[e.user.role as Role] ?? e.user.role, e.employmentType, e.status, day(e.dateOfJoining), day(e.dateOfExit), full(e.manager), e.dateOfBirth ? e.dateOfBirth.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : ""]),
      ];
    },
  },
  allocation: {
    title: "Master client allocation",
    description: "Every client with its whole team, services and gaps. The fee column is for admins.",
    filter: "none",
    allowed: (who) => who.role === "ADMIN" || who.role === "MANAGER",
    rows: async (who) => {
      const fees = who.role === "ADMIN";
      const sheet = await allocationSheet("ALL", { fees });
      return [
        ["Client", "Status", "Services", "Team leader", "Account manager", ...CLIENT_ROLES.map((r) => SHORT_ROLE[r]), ...(fees ? ["Monthly fee"] : []), "Delivered this month", "Promised this month", "Missing"],
        ...sheet.map((c) => [c.name, c.status, c.services.map((s) => SERVICE_LABEL[s]).join(", "), full(c.leader), full(c.accountManager), ...CLIENT_ROLES.map((r) => c.team[r].map(full).join(", ")), ...(fees ? [c.fee ?? ""] : []), c.delivered, c.promised, c.gaps.map((g) => (g === "TEAM_LEADER" ? "Team leader" : g === "SERVICES" ? "Services" : SHORT_ROLE[g])).join(", ")]),
      ];
    },
  },
  clients: {
    title: "Clients",
    description: "Services, team, delivery against promises and ratings. Fees and money columns appear for admins and the accountant.",
    filter: "range",
    allowed: managersOrAccounts,
    rows: async (who, { from, to }) => {
      const money = isFinance(who);
      const month = monthKey(to);
      const [clients, progress] = await Promise.all([
        prisma.client.findMany({
          where: money ? {} : { AND: [clientScope(who)] },
          include: {
            services: true, teamLeader: true, accountManager: true, allocations: { include: { employee: true } },
            ratings: { where: { weekStart: { gte: from, lte: to } } },
            posts: { where: { scheduledFor: { gte: from, lte: to } }, select: { status: true } },
            invoices: { where: { date: { gte: from, lte: to } }, select: { amount: true, payments: { select: { amount: true } } } },
          },
          orderBy: { name: "asc" },
        }),
        deliverableProgress(month),
      ]);
      return [
        ["Client", "Status", "Industry", "Services", "Team leader", "Account manager", "Strategists", "Started", "Posts planned", "Posts published", "Posts rejected", `Delivered in ${month}`, `Promised in ${month}`, "Average rating", ...(money ? ["Monthly fee", "Billed in range", "Paid against those bills"] : [])],
        ...clients.map((c) => {
          const rows = progress.filter((p) => p.clientId === c.id);
          return [
            c.name, c.status, c.industry ?? "", c.services.map((s) => SERVICE_LABEL[s.service as Service] ?? s.service).join(", "), full(c.teamLeader), full(c.accountManager),
            c.allocations.filter((a) => a.jobRole === "BRAND_STRATEGIST").map((a) => full(a.employee)).join(", "), day(c.startDate),
            c.posts.length, c.posts.filter((p) => p.status === "PUBLISHED").length, c.posts.filter((p) => p.status === "REJECTED").length,
            rows.reduce((s, p) => s + Math.min(p.done, p.monthly), 0), rows.reduce((s, p) => s + p.monthly, 0),
            c.ratings.length ? Math.round((c.ratings.reduce((s, r) => s + r.overall, 0) / c.ratings.length) * 10) / 10 : "",
            ...(money ? [c.monthlyFee ?? "", c.invoices.reduce((s, i) => s + i.amount, 0), c.invoices.reduce((s, i) => s + i.payments.reduce((x, p) => x + p.amount, 0), 0)] : []),
          ];
        }),
      ];
    },
  },
  tasks: {
    title: "Tasks",
    description: "Tasks due in the dates chosen, with who has them and whether they were on time. You get your own unless you manage the team.",
    filter: "range",
    allowed: () => true,
    rows: async (who, { from, to }) => {
      const today = dateOnly();
      const tasks = await prisma.task.findMany({
        where: { dueDate: { gte: from, lte: to }, AND: [managers(who) ? taskScope(who) : { assignees: { some: { employeeId: who.employeeId } } }] },
        include: { project: { include: { client: true } }, assignees: { include: { employee: true } }, createdBy: true },
        orderBy: { dueDate: "asc" },
      });
      return [
        ["Task", "Client", "Project", "Status", "Priority", "Assigned to", "Due", "Completed", "On time", "Type of work", "Team role", "Tags", "Created by"],
        ...tasks.map((t) => [t.title, t.project.client.name, t.project.name, t.status, t.priority, t.assignees.map((a) => full(a.employee)).join(", "), day(t.dueDate), t.completedAt ? day(dateOnly(t.completedAt)) : "", t.completedAt ? (dateOnly(t.completedAt) <= t.dueDate! ? "Yes" : "Late") : t.dueDate! < today ? "Overdue" : "", t.nature ?? "", role(t.jobRole), (t.tags ?? "").split(",").filter(Boolean).join(", "), full(t.createdBy)]),
      ];
    },
  },
  performance: {
    title: "Performance",
    description: "Appraisal scores by part for a month or quarter, with any saved adjustment.",
    filter: "period",
    allowed: hr,
    rows: async (who, { period }) => {
      const key = periodRange(period) ? period : monthKey(dateOnly());
      const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, ...(who.role !== "ADMIN" && { user: { role: { not: "ADMIN" } } }) }, include: { department: true, appraisals: { where: { period: key } } }, orderBy: { firstName: "asc" } });
      const cards = await scorecards(key, people.map((p) => p.id));
      return [
        ["Period", "Code", "Name", "Department", "Punctuality", "Productivity", "Client rating", "Helping each other", "Ideas", "Score now", "Grade", "Saved score", "Adjustment", "Final", "Shared"],
        ...people.map((p) => {
          const card = cards.get(p.id)!;
          const saved = p.appraisals[0];
          return [periodRange(key)!.label, p.employeeCode, full(p), p.department?.name ?? "", ...card.parts.map((x) => x.score ?? ""), card.total ?? "", card.total === null ? "" : grade(card.total), saved ? Math.round(saved.total) : "", saved?.adjustment ?? "", saved ? Math.min(Math.max(Math.round(saved.total + saved.adjustment), 0), 100) : "", saved?.sharedAt ? "Yes" : ""];
        }),
      ];
    },
  },
  salaries: {
    title: "Salaries paid",
    description: "Every payslip in the months chosen: earnings, deductions, reimbursements and net pay.",
    filter: "range",
    allowed: (who) => canRunPayroll(who.role),
    rows: async (_who, { from, to }) => {
      const first = monthKey(from);
      const last = monthKey(to);
      const runs = (await prisma.payrollRun.findMany({ include: { payslips: true }, orderBy: [{ year: "asc" }, { month: "asc" }] })).filter((r) => {
        const key = `${r.year}-${String(r.month).padStart(2, "0")}`;
        return key >= first && key <= last;
      });
      return [
        ["Month", "Run status", "Code", "Name", "Department", "Unpaid days", "Gross", "PF", "ESI", "Professional tax", "TDS", "Other deductions", "Total deductions", "Reimbursements", "Net pay"],
        ...runs.flatMap((r) =>
          r.payslips.map((p) => {
            const d = JSON.parse(p.breakdown) as Breakdown;
            const of = (label: string) => d.deductionLines.find((l) => l.label === label)?.amount ?? 0;
            return [monthLabel(r.year, r.month), r.status, d.employee.code, d.employee.name, d.employee.department ?? "", p.lopDays, p.grossPay, of("Provident fund"), of("ESI"), of("Professional tax"), of("TDS (income tax)"), of("Other deductions"), p.deductions, p.reimbursements, p.netPay];
          })
        ),
      ];
    },
  },
  structures: {
    title: "Salary structures",
    description: "Each person's current salary break-up.",
    filter: "none",
    allowed: (who) => canRunPayroll(who.role),
    rows: async () => {
      const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, include: { salaryStructures: { where: { effectiveFrom: { lte: dateOnly() } }, orderBy: { effectiveFrom: "desc" }, take: 1 } }, orderBy: { employeeCode: "asc" } });
      return [
        ["Code", "Name", "Designation", "Effective from", "Basic", "HRA", "Other allowances", "Monthly gross", "Annual CTC"],
        ...people.map((e) => {
          const s = e.salaryStructures[0];
          if (!s) return [e.employeeCode, full(e), e.designation, "Not set", "", "", "", "", ""];
          const other = Object.values(JSON.parse(s.allowances) as Record<string, number>).reduce((a, b) => a + Number(b), 0);
          return [e.employeeCode, full(e), e.designation, day(s.effectiveFrom), s.basic, s.hra, other, s.basic + s.hra + other, s.ctc];
        }),
      ];
    },
  },
  attendance: {
    title: "Attendance",
    description: "Daily in and out times.",
    filter: "range",
    allowed: managersOrAccounts,
    rows: async (_who, { from, to }) => {
      const records = await prisma.attendanceRecord.findMany({ where: { date: { gte: from, lte: to } }, include: { employee: true }, orderBy: [{ date: "asc" }, { employeeId: "asc" }] });
      return [["Date", "Code", "Name", "Status", "In", "Out", "Note"], ...records.map((a) => [day(a.date), a.employee.employeeCode, full(a.employee), a.status, time(a.checkIn), time(a.checkOut), a.notes ?? ""])];
    },
  },
  leave: {
    title: "Leave",
    description: "Leave requests that fall in the dates chosen.",
    filter: "range",
    allowed: (who) => hr(who) || isFinance(who),
    rows: async (_who, { from, to }) => {
      const list = await prisma.leaveRequest.findMany({ where: { startDate: { lte: to }, endDate: { gte: from } }, include: { employee: true, leaveType: true, approver: true }, orderBy: { startDate: "asc" } });
      return [["Code", "Name", "Type", "From", "To", "Days", "Status", "Decided by", "Reason"], ...list.map((l) => [l.employee.employeeCode, full(l.employee), l.leaveType.name, day(l.startDate), day(l.endDate), l.days, l.status, full(l.approver), l.reason])];
    },
  },
  leads: {
    title: "Leads",
    description: "Enquiries received in the dates chosen, with source, campaign, stage and value.",
    filter: "range",
    allowed: canUseLeads,
    rows: async (_who, { from, to }) => {
      const list = await prisma.lead.findMany({ where: { duplicateOfId: null, createdAt: { gte: new Date(from.getTime() - 5.5 * 3600_000), lt: new Date(to.getTime() + 18.5 * 3600_000) } }, include: { owner: true }, orderBy: { createdAt: "asc" } });
      return [["Received", "Name", "Company", "Phone", "Email", "City", "Source", "Campaign", "Stage", "Value", "Owner", "First contacted", "Won on", "Why lost", "Test"], ...list.map((l) => [day(dateOnly(l.createdAt)), l.name, l.company ?? "", l.phone ?? "", l.email ?? "", l.city ?? "", SOURCE_LABEL[l.source] ?? l.source, l.campaign ?? l.utmCampaign ?? "", STAGE_LABEL[l.stage], l.value ?? "", full(l.owner), l.firstContactedAt ? day(dateOnly(l.firstContactedAt)) : "", l.wonAt ? day(dateOnly(l.wonAt)) : "", l.lostReason ?? "", l.isTest ? "Yes" : ""])];
    },
  },
  cash: {
    title: "Cash register",
    description: "Money in and out, with voided entries marked.",
    filter: "range",
    allowed: isFinance,
    rows: async (_who, { from, to }) => {
      const [before, entries] = await Promise.all([
        prisma.cashEntry.groupBy({ by: ["direction"], _sum: { amount: true }, where: { voidedAt: null, date: { lt: from } } }),
        prisma.cashEntry.findMany({ where: { date: { gte: from, lte: to } }, include: { client: true, createdBy: true, voidedBy: true }, orderBy: [{ date: "asc" }, { number: "asc" }] }),
      ]);
      let balance = before.reduce((s, r) => s + (r.direction === "IN" ? 1 : -1) * (r._sum.amount ?? 0), 0);
      const rows: Rows = [["Voucher", "Date", "Received from / paid to", "Category", "Note", "Client", "In", "Out", "Balance", "Recorded by", "Void"]];
      rows.push(["", day(from), "Opening balance", "", "", "", "", "", Math.round(balance * 100) / 100, "", ""]);
      for (const e of entries) {
        if (!e.voidedAt) balance += e.direction === "IN" ? e.amount : -e.amount;
        rows.push([e.number, day(e.date), e.party, e.category, e.description ?? "", e.client?.name ?? "", e.direction === "IN" ? e.amount : "", e.direction === "OUT" ? e.amount : "", e.voidedAt ? "" : Math.round(balance * 100) / 100, full(e.createdBy), e.voidedAt ? `Void: ${e.voidReason} (${full(e.voidedBy)})` : ""]);
      }
      return rows;
    },
  },
  vendors: {
    title: "Vendor payments",
    description: "Requests due in the dates chosen and how they were paid.",
    filter: "range",
    allowed: isFinance,
    rows: async (_who, { from, to }) => {
      const list = await prisma.vendorRequest.findMany({ where: { dueDate: { gte: from, lte: to } }, include: { requestedBy: true, decidedBy: true, client: true }, orderBy: { dueDate: "asc" } });
      return [["Due", "Vendor", "Kind", "Amount", "Status", "Purpose", "Client", "Requested by", "Decided by", "Paid on", "Paid by", "Reference"], ...list.map((r) => [day(r.dueDate), r.vendorName, r.kind, r.amount ?? "", VENDOR_STATUS[r.status] ?? r.status, r.purpose, r.client?.name ?? "", full(r.requestedBy), full(r.decidedBy), day(r.paidAt), r.paidMode ? MODE_LABEL[r.paidMode] : "", r.paidReference ?? ""])];
    },
  },
};

/** The dates asked for, or this month when none are given. */
export function exportRange(from: string | null, to: string | null) {
  const valid = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime()) ? new Date(v) : null);
  const month = monthRange(monthKey(dateOnly()));
  const start = valid(from) ?? month.start;
  const end = valid(to) ?? new Date(month.end.getTime() - 86_400_000);
  return start <= end ? { from: start, to: end } : { from: end, to: start };
}
