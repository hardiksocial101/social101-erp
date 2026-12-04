"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { dateOnly } from "@/lib/date";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { DEPARTMENTS, LEAVE_TYPES } from "@/lib/reference-data";

const SetupSchema = z
  .object({
    token: z.string().min(1, { message: "Enter the setup code." }),
    firstName: z.string().trim().min(1, { message: "First name is required." }).max(100),
    lastName: z.string().trim().min(1, { message: "Last name is required." }).max(100),
    email: z.string().trim().email({ message: "Enter a valid email." }).max(180),
    password: z.string().min(12, { message: "Use at least 12 characters for the admin password." }),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "The passwords do not match." });

export type SetupState = { error?: string } | undefined;

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function setupFirstAdmin(_state: SetupState, formData: FormData): Promise<SetupState> {
  const expected = process.env.SETUP_TOKEN;
  if (!expected || (await prisma.user.count()) > 0) {
    return { error: "Setup has already been completed or is switched off." };
  }

  if (!(await allowAttempt([{ key: `setup:${(await clientIp()).slice(0, 45)}`, limit: 10 }]))) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }

  const validated = SetupSchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }
  const { token, firstName, lastName, email, password } = validated.data;
  if (!timingSafeEqual(digest(token), digest(expected))) {
    return { error: "The setup code is not correct." };
  }

  const passwordHash = await hashPassword(password);
  const today = dateOnly();

  await prisma.$transaction(async (tx) => {
    await tx.companySettings.upsert({
      where: { id: "singleton" },
      update: {},
      create: { id: "singleton", name: "Social101" },
    });
    for (const name of DEPARTMENTS) {
      await tx.department.upsert({ where: { name }, update: {}, create: { name } });
    }
    for (const type of LEAVE_TYPES) {
      await tx.leaveType.upsert({ where: { code: type.code }, update: {}, create: type });
    }

    const department = await tx.department.findUniqueOrThrow({ where: { name: "HR & Admin" } });
    const user = await tx.user.create({ data: { email, passwordHash, role: "ADMIN" } });
    await tx.employee.create({
      data: {
        userId: user.id,
        employeeCode: "EMP001",
        firstName,
        lastName,
        designation: "Administrator",
        departmentId: department.id,
        dateOfJoining: today,
      },
    });
  });

  redirect("/login");
}
