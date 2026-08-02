"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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

  const user = await prisma.user.findUnique({
    where: { email },
    include: { employee: true },
  });

  if (!user || user.status !== "ACTIVE" || !user.employee) {
    return { error: "Invalid email or password." };
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return { error: "Invalid email or password." };
  }

  await createSession({
    userId: user.id,
    employeeId: user.employee.id,
    role: user.role as Role,
    name: `${user.employee.firstName} ${user.employee.lastName}`,
  });

  redirect("/dashboard");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
