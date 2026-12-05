"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { record, nameOf } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { nextEmployeeCode } from "@/lib/employee-code";
import { sendMail } from "@/lib/mail";
import { PROTECTED_ROLES, ROLE_LABEL } from "@/lib/modules";
import { notify } from "@/lib/notify";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/dal";
import { JobRole } from "@/lib/agency";
import { issueOnboarding } from "@/lib/document-issue";
import type { Role } from "@/lib/session";
import { EmployeeFormSchema } from "@/lib/validations/employee";

export type EmployeeFormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

function parseForm(formData: FormData) {
  return EmployeeFormSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password") ?? "",
    role: formData.get("role"),
    employeeCode: formData.get("employeeCode"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    designation: formData.get("designation"),
    departmentId: formData.get("departmentId"),
    // The dropdown sends "none" for "No manager".
    managerId: String(formData.get("managerId") ?? "").replace(/^none$/, ""),
    employmentType: formData.get("employmentType"),
    status: formData.get("status"),
    dateOfJoining: formData.get("dateOfJoining"),
    phone: formData.get("phone") ?? "",
    jobRole: formData.get("jobRole") ?? "",
    dateOfBirth: formData.get("dateOfBirth") ?? "",
  });
}

// These roles open money, leads or everything, so only an admin hands them out.
const ADMIN_ONLY = "Only an admin can give or remove the Admin, HR, Accountant or BD Executive role, or change those people's sign-in details.";

/** Both must be one person's alone. Saving a repeat would otherwise fail with only an error page. */
async function taken(data: { email: string; employeeCode: string }, self?: { id: string; userId: string }) {
  if (await prisma.user.findFirst({ where: { email: data.email, ...(self && { NOT: { id: self.userId } }) }, select: { id: true } })) {
    return "A user with this email already exists.";
  }
  const holder = await prisma.employee.findFirst({ where: { employeeCode: data.employeeCode, ...(self && { NOT: { id: self.id } }) }, select: { firstName: true, lastName: true } });
  if (!holder) return null;
  const all = await prisma.employee.findMany({ select: { employeeCode: true }, orderBy: { createdAt: "desc" } });
  const free = nextEmployeeCode(all.map((e) => e.employeeCode));
  return `Employee code ${data.employeeCode} is already used by ${holder.firstName} ${holder.lastName}.${free ? ` The next free one is ${free}.` : ""}`;
}

export async function createEmployee(_state: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  await requireModule("employees");
  const session = await requireRole(["ADMIN", "HR"]);

  const validated = parseForm(formData);
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const data = validated.data;

  if (!data.password) {
    return { error: "Set an initial password for the new employee." };
  }
  if (PROTECTED_ROLES.includes(data.role) && session.role !== "ADMIN") return { error: ADMIN_ONLY };

  const clash = await taken(data);
  if (clash) return { error: clash };

  const passwordHash = await hashPassword(data.password);

  const employee = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: data.email, passwordHash, role: data.role, mustChangePassword: true },
    });
    return tx.employee.create({
      data: {
        userId: user.id,
        employeeCode: data.employeeCode,
        firstName: data.firstName,
        lastName: data.lastName,
        designation: data.designation,
        departmentId: data.departmentId,
        managerId: data.managerId || null,
        employmentType: data.employmentType,
        status: data.status,
        dateOfJoining: new Date(data.dateOfJoining),
        phone: data.phone || null,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
        jobRole: (JobRole as readonly string[]).includes(data.jobRole ?? "") ? data.jobRole : null,
      },
    });
  });

  await issueOnboarding(employee.id, session.employeeId);
  await record(session, PROTECTED_ROLES.includes(data.role) ? "ACCESS" : "PEOPLE", `Added ${data.firstName} ${data.lastName} as ${ROLE_LABEL[data.role]}`, { alert: PROTECTED_ROLES.includes(data.role) });

  revalidatePath("/employees");
  redirect(`/employees/${employee.id}`);
}

export async function updateEmployee(
  employeeId: string,
  _state: EmployeeFormState,
  formData: FormData
): Promise<EmployeeFormState> {
  await requireModule("employees");
  const session = await requireRole(["ADMIN", "HR"]);

  const validated = parseForm(formData);
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const data = validated.data;

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, include: { user: true } });
  if (!employee) {
    return { error: "Employee not found." };
  }

  // Without this, HR could promote themselves, or take over one of these accounts by resetting it.
  if (session.role !== "ADMIN") {
    const guarded = PROTECTED_ROLES.includes(employee.user.role as Role);
    const changesRole = data.role !== employee.user.role;
    if ((changesRole && (guarded || PROTECTED_ROLES.includes(data.role))) || (guarded && (data.password || data.email !== employee.user.email))) {
      return { error: ADMIN_ONLY };
    }
  }
  const isSelf = employee.userId === session.userId;
  if (data.password && isSelf) return { error: "Change your own password from My account." };

  if (employee.managerId === employeeId) {
    return { error: "An employee cannot be their own manager." };
  }
  const clash = await taken(data, employee);
  if (clash) return { error: clash };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: employee.userId },
      data: {
        email: data.email,
        role: data.role,
        // A password set by someone else must be replaced at the next sign-in, and ends current sessions.
        ...(data.password
          ? { passwordHash: await hashPassword(data.password), mustChangePassword: true, sessionVersion: { increment: 1 } }
          : {}),
      },
    });
    await tx.employee.update({
      where: { id: employeeId },
      data: {
        employeeCode: data.employeeCode,
        firstName: data.firstName,
        lastName: data.lastName,
        designation: data.designation,
        departmentId: data.departmentId,
        managerId: data.managerId && data.managerId !== employeeId ? data.managerId : null,
        employmentType: data.employmentType,
        status: data.status,
        dateOfJoining: new Date(data.dateOfJoining),
        phone: data.phone || null,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
        jobRole: (JobRole as readonly string[]).includes(data.jobRole ?? "") ? data.jobRole : null,
      },
    });
  });

  const who = `${data.firstName} ${data.lastName}`;
  if (data.role !== employee.user.role) await record(session, "ACCESS", `Changed ${who} from ${ROLE_LABEL[employee.user.role as Role]} to ${ROLE_LABEL[data.role]}`, { alert: PROTECTED_ROLES.includes(data.role) });
  if (data.password || data.email !== employee.user.email) await record(session, "SECURITY", `Changed the sign-in ${data.password ? "password" : "email"} of ${who}`);
  await record(session, "PEOPLE", data.status !== employee.status ? `Marked ${who} as ${data.status.toLowerCase().replace("_", " ")}` : `Edited ${who}`);
  // Nobody's way in is changed without their knowing.
  if (!isSelf && (data.password || data.email !== employee.user.email)) {
    const what = data.password && data.email !== employee.user.email ? "sign-in email and password" : data.password ? "password" : "sign-in email";
    const title = `${session.name} changed your ${what}`;
    const body = "If you didn't expect this, tell an admin straight away.";
    await notify([employeeId], { type: "SECURITY", title, body, link: "/account" });
    if (data.email !== employee.user.email) {
      const old = employee.user.email;
      after(async () => {
        try {
          await sendMail({ to: old, subject: title, text: `${title}.\n\n${body}` });
        } catch (error) {
          console.error("Email not sent:", error instanceof Error ? error.message : error);
        }
      });
    }
  }

  revalidatePath("/employees");
  revalidatePath(`/employees/${employeeId}`);
  redirect(`/employees/${employeeId}`);
}

/** For a lost phone: the person sets up their authenticator again at the next sign-in. */
export async function resetAuthenticator(employeeId: string) {
  const session = await requireRole(["ADMIN"]);
  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee || employee.userId === session.userId) return;
  await prisma.user.update({
    where: { id: employee.userId },
    data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, backupCodes: null, sessionVersion: { increment: 1 } },
  });
  await record(session, "SECURITY", `Reset the authenticator of ${await nameOf(employeeId)}`, { alert: true });
  await notify([employeeId], { type: "SECURITY", title: `${session.name} reset your authenticator`, body: "If you didn't ask for this, tell an admin straight away.", link: "/account" });
  revalidatePath(`/employees/${employeeId}`);
}
