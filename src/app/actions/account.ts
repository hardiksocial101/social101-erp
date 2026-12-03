"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { allowAttempt, clearAttempts } from "@/lib/login-throttle";
import { prisma } from "@/lib/prisma";
import { unseal } from "@/lib/secret-box";
import { deleteSession } from "@/lib/session";
import { startSession } from "@/lib/sign-in";
import { hashBackupCode, matchTotp, newBackupCodes } from "@/lib/totp";
import { NewPasswordSchema } from "@/lib/validations/password";

export type AccountState = { error?: string; ok?: boolean; backupCodes?: string[] } | undefined;

const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

/** Every change to sign-in details needs the current password, even on a signed-in device. */
async function confirmPassword(password: string) {
  const session = await verifySession();
  const rules = [{ key: `account:${session.userId}`, limit: 6 }];
  if (!(await allowAttempt(rules))) return { error: TOO_MANY } as const;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  if (!(await bcrypt.compare(password, user.passwordHash))) return { error: "Your current password is wrong." } as const;
  await clearAttempts(rules);
  return { user } as const;
}

export async function changePassword(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return { error: confirmed.error };

  const validated = NewPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!validated.success) return { error: validated.error.issues[0]?.message };

  await prisma.user.update({
    where: { id: confirmed.user.id },
    data: { passwordHash: await bcrypt.hash(validated.data.password, 10), sessionVersion: { increment: 1 } },
  });
  await startSession(confirmed.user.id); // other devices are signed out; this one stays
  return { ok: true };
}

export async function regenerateBackupCodes(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return { error: confirmed.error };
  const backupCodes = newBackupCodes();
  await prisma.user.update({
    where: { id: confirmed.user.id },
    data: { backupCodes: JSON.stringify(backupCodes.map(hashBackupCode)) },
  });
  return { backupCodes };
}

/** Moving to a new phone: needs the password and a code from the old one, then sets up again at sign-in. */
export async function replaceAuthenticator(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return { error: confirmed.error };
  const { user } = confirmed;
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!user.totpSecret || matchTotp(unseal(user.totpSecret), code, user.totpLastStep) === null) {
    return { error: "That code didn't match your current authenticator." };
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { totpSecret: null, totpEnabledAt: null, backupCodes: null, sessionVersion: { increment: 1 } },
  });
  await deleteSession();
  redirect("/login");
}
