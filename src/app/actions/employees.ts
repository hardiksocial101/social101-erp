"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/access";
import { PROTECTED_ROLES } from "@/lib/modules";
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
    managerId: formData.get("managerId") ?? "",
    employmentType: formData.get("employmentType"),
    status: formData.get("status"),
    dateOfJoining: formData.get("dateOfJoining"),
    phone: formData.get("phone") ?? "",
    jobRole: formData.get("jobRole") ?? "",
    dateOfBirth: formData.get("dateOfBirth") ?? "",
  });
}

// These roles open money, leads or everything, so only an admin hands them out.
const ADMIN_ONLY = "Only an admin can give or remove the Admin, Accountant or BD Executive role, or change those people's sign-in details.";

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

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return { error: "A user with this email already exists." };
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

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

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: employee.userId },
      data: {
        email: data.email,
        role: data.role,
        // A password set by someone else must be replaced at the next sign-in, and ends current sessions.
        ...(data.password
          ? { passwordHash: await bcrypt.hash(data.password, 10), mustChangePassword: true, sessionVersion: { increment: 1 } }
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
  revalidatePath(`/employees/${employeeId}`);
}
