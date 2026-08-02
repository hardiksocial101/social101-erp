"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/dal";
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
  });
}

export async function createEmployee(_state: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  await requireRole(["ADMIN", "HR"]);

  const validated = parseForm(formData);
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const data = validated.data;

  if (!data.password) {
    return { error: "Set an initial password for the new employee." };
  }

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return { error: "A user with this email already exists." };
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  const employee = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email: data.email, passwordHash, role: data.role },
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
      },
    });
  });

  revalidatePath("/employees");
  redirect(`/employees/${employee.id}`);
}

export async function updateEmployee(
  employeeId: string,
  _state: EmployeeFormState,
  formData: FormData
): Promise<EmployeeFormState> {
  await requireRole(["ADMIN", "HR"]);

  const validated = parseForm(formData);
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const data = validated.data;

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, include: { user: true } });
  if (!employee) {
    return { error: "Employee not found." };
  }

  if (employee.managerId === employeeId) {
    return { error: "An employee cannot be their own manager." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: employee.userId },
      data: {
        email: data.email,
        role: data.role,
        ...(data.password ? { passwordHash: await bcrypt.hash(data.password, 10) } : {}),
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
      },
    });
  });

  revalidatePath("/employees");
  revalidatePath(`/employees/${employeeId}`);
  redirect(`/employees/${employeeId}`);
}
