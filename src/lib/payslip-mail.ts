import "server-only";

import { sendMail } from "@/lib/mail";
import { payslipPdf } from "@/lib/payslip-pdf";
import { prisma } from "@/lib/prisma";

/** Emails each person their own payslip. Used when a month is finalised. */
export async function emailPayslips(payslipIds: string[]) {
  for (const id of payslipIds) {
    try {
      const file = await payslipPdf(id);
      const employee = await prisma.employee.findUnique({ where: { id: file.employeeId }, include: { user: true } });
      if (!employee) continue;
      await sendMail({
        to: employee.user.email,
        subject: `Your payslip for ${file.month}`,
        text: `Hi ${employee.firstName},\n\nYour payslip for ${file.month} is attached.`,
        attachments: [{ filename: file.filename, content: file.bytes, contentType: "application/pdf" }],
      });
    } catch (error) {
      console.error("Payslip email not sent:", error instanceof Error ? error.message : error);
    }
  }
}
