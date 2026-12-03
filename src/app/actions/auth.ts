"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canSignIn } from "@/lib/account";
import { dateOnly } from "@/lib/date";
import { allowAttempt, clearAttempts, clientIp } from "@/lib/login-throttle";
import { createSession, deleteSession, type Role } from "@/lib/session";

const LoginSchema = z.object({
  email: z.string().trim().email({ message: "Enter a valid email." }),
  password: z.string().min(1, { message: "Password is required." }),
});

export type LoginState =
  | {
      error?: string;
    }
  | undefined;

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const validated = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }

  const { email, password } = validated.data;

  const ip = await clientIp();
  const account = email.toLowerCase().slice(0, 120);
  // The per-account limit still holds if someone fakes their IP address.
  const ownRules = [
    { key: `login:${account}:${ip.slice(0, 45)}`, limit: 5 },
    { key: `login:${account}`, limit: 20 },
  ];
  if (!(await allowAttempt([...ownRules, { key: `login-ip:${ip.slice(0, 45)}`, limit: 60 }]))) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { employee: true },
  });

  if (!user?.employee || !canSignIn(user)) {
    return { error: "Invalid email or password." };
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return { error: "Invalid email or password." };
  }

  await clearAttempts(ownRules);

  await createSession({
    userId: user.id,
    employeeId: user.employee.id,
    role: user.role as Role,
    name: `${user.employee.firstName} ${user.employee.lastName}`,
  });

  // First login of the day is the employee's in-time; later logins never overwrite it.
  const today = dateOnly();
  const existingAttendance = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: user.employee.id, date: today } },
  });
  if (!existingAttendance?.checkIn) {
    await prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId: user.employee.id, date: today } },
      update: { checkIn: new Date(), status: "PRESENT" },
      create: { employeeId: user.employee.id, date: today, checkIn: new Date(), status: "PRESENT" },
    });
  }

  redirect("/dashboard");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
