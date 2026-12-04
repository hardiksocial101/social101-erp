import "server-only";

import { formatDate, dateOnly } from "@/lib/date";
import { fillTemplate, type LetterValues } from "@/lib/documents";
import { notify } from "@/lib/notify";
import { rupees } from "@/lib/payroll";
import { toSalary } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export async function letterValues(employeeId: string): Promise<LetterValues> {
  const [e, settings] = await Promise.all([
    prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      include: { department: true, manager: true, salaryStructures: { orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }], take: 1 } },
    }),
    getSettings(),
  ]);
  const salary = e.salaryStructures[0] && toSalary(e.salaryStructures[0]);
  const monthly = salary ? salary.basic + salary.hra + salary.special : 0;
  return {
    name: `${e.firstName} ${e.lastName}`,
    firstName: e.firstName,
    employeeCode: e.employeeCode,
    designation: e.designation,
    department: e.department?.name ?? "",
    manager: e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : "",
    joiningDate: formatDate(e.dateOfJoining),
    monthlySalary: monthly ? rupees(monthly) : "",
    annualSalary: monthly ? rupees(monthly * 12) : "",
    today: formatDate(dateOnly()),
    company: settings.name,
    signatory: settings.signatoryName ?? "",
    signatoryTitle: settings.signatoryTitle ?? "",
  };
}

/** Whether a template prints anyone's salary. */
export const statesSalary = (body: string | null) => /\{\{\s*(monthly|annual)Salary\s*\}\}/.test(body ?? "");

/**
 * Gives a document to people. The text is filled in and fixed now, so later edits to the template
 * never change what someone has already received. Non-letters aren't issued twice.
 */
export async function issueTo(documentId: string, employeeIds: string[], issuedById: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, title: true, body: true, category: true, archivedAt: true },
  });
  if (!document || document.archivedAt) return 0;

  const already = new Set(
    document.category === "LETTER"
      ? []
      : (await prisma.documentIssue.findMany({ where: { documentId, revokedAt: null }, select: { employeeId: true } })).map((i) => i.employeeId)
  );
  const targets = (
    await prisma.employee.findMany({ where: { id: { in: employeeIds }, status: { not: "EXITED" } }, select: { id: true } })
  ).filter((e) => !already.has(e.id));

  for (const { id } of targets) {
    const values = document.body ? await letterValues(id) : null;
    const renderedBody = values && document.body ? fillTemplate(document.body, values) : null;
    const hasPay = statesSalary(document.body) && Boolean(values?.monthlySalary);
    const issue = await prisma.documentIssue.create({
      data: { documentId, employeeId: id, issuedById, title: document.title, renderedBody, hasPay },
    });
    await notify([id], { type: "DOCUMENT", title: `New document: ${document.title}`, link: `/documents/view/${issue.id}` }, issuedById);
  }
  return targets.length;
}

/** Hands a new joiner everything marked "for new staff". */
export async function issueOnboarding(employeeId: string, issuedById: string) {
  const documents = await prisma.document.findMany({ where: { forNewStaff: true, archivedAt: null }, select: { id: true } });
  for (const d of documents) await issueTo(d.id, [employeeId], issuedById);
}
