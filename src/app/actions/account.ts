"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { record } from "@/lib/audit";
import { verifySession } from "@/lib/dal";
import { allowAttempt, clearAttempts } from "@/lib/login-throttle";
import { setPendingLogin } from "@/lib/pending-login";
import { checkPassword, hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { openSecret, sealSecret } from "@/lib/vault";
import { deleteSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { startSession } from "@/lib/sign-in";
import { needsTwoStep } from "@/lib/sign-in-rules";
import { hashBackupCode, matchTotp, newBackupCodes, newTotpSecret } from "@/lib/totp";
import { NewPasswordSchema } from "@/lib/validations/password";

export type AccountState = { error?: string; ok?: boolean; backupCodes?: string[] } | undefined;

const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

/** Every change to sign-in details needs the current password, even on a signed-in device. */
async function confirmPassword(password: string) {
  const session = await verifySession();
  const rules = [{ key: `account:${session.userId}`, limit: 6 }];
  if (!(await allowAttempt(rules))) return { error: TOO_MANY } as const;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  if (!(await checkPassword(password, user.passwordHash))) return { error: "Your current password is wrong." } as const;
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
    data: { passwordHash: await hashPassword(validated.data.password), sessionVersion: { increment: 1 } },
  });
  await prisma.userSession.deleteMany({ where: { userId: confirmed.user.id } });
  await startSession(confirmed.user.id); // other devices are signed out; this one stays
  await record({ name: confirmed.user.email }, "SECURITY", "Changed their password");
  return { ok: true };
}

export async function regenerateBackupCodes(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return { error: confirmed.error };
  const backupCodes = newBackupCodes();
  await record({ name: confirmed.user.email }, "SECURITY", "Made new recovery codes");
  await prisma.user.update({
    where: { id: confirmed.user.id },
    data: { backupCodes: JSON.stringify(backupCodes.map(hashBackupCode)) },
  });
  return { backupCodes };
}

/** Starts authenticator setup: signs out, then shows the QR code before signing back in. */
async function beginAuthenticatorSetup(userId: string): Promise<never> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { totpSecret: null, totpEnabledAt: null, backupCodes: null, totpPendingSecret: await sealSecret(newTotpSecret()), sessionVersion: { increment: 1 } },
  });
  await record({ name: user.email }, "SECURITY", "Started setting up an authenticator");
  await deleteSession();
  await setPendingLogin({ pendingUserId: userId, version: user.sessionVersion, verified: false });
  redirect("/login/authenticator");
}

export async function turnOnTwoStep(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return { error: confirmed.error };
  if (confirmed.user.totpEnabledAt) return { error: "Two-step sign-in is already on." };
  await beginAuthenticatorSetup(confirmed.user.id);
}

/** Changing anything about an existing authenticator needs the password and a current code. */
async function confirmAuthenticatorOwner(formData: FormData) {
  const confirmed = await confirmPassword(String(formData.get("current") ?? ""));
  if ("error" in confirmed) return confirmed;
  const { user } = confirmed;
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!user.totpSecret || matchTotp(openSecret(user.totpSecret), code, user.totpLastStep) === null) {
    return { error: "That code didn't match your current authenticator." } as const;
  }
  return confirmed;
}

export async function replaceAuthenticator(_state: AccountState, formData: FormData): Promise<AccountState> {
  const confirmed = await confirmAuthenticatorOwner(formData);
  if ("error" in confirmed) return { error: confirmed.error };
  await beginAuthenticatorSetup(confirmed.user.id);
}

export async function turnOffTwoStep(_state: AccountState, formData: FormData): Promise<AccountState> {
  const { role } = await verifySession();
  if (needsTwoStep(role, (await getSettings()).requireTwoStep)) return { error: "Two-step sign-in is required for your account, so it can't be turned off." };
  const confirmed = await confirmAuthenticatorOwner(formData);
  if ("error" in confirmed) return { error: confirmed.error };
  await prisma.user.update({
    where: { id: confirmed.user.id },
    data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, backupCodes: null, sessionVersion: { increment: 1 } },
  });
  await startSession(confirmed.user.id);
  await record({ name: confirmed.user.email }, "SECURITY", "Turned two-step sign-in off");
  revalidatePath("/account");
  return { ok: true };
}

export async function signOutOtherDevices() {
  const session = await verifySession();
  await record(session, "SECURITY", "Signed out their other devices");
  await prisma.userSession.deleteMany({ where: { userId: session.userId, id: { not: session.sid ?? "" } } });
  revalidatePath("/account");
}

export async function setEmailPreference(wanted: boolean) {
  const session = await verifySession();
  await prisma.employee.update({ where: { id: session.employeeId }, data: { emailNotify: Boolean(wanted) } });
  revalidatePath("/account");
}

export async function setBirthday(formData: FormData) {
  const session = await verifySession();
  const value = String(formData.get("dateOfBirth") ?? "");
  if (value && !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(value)) return;
  const dateOfBirth = value ? new Date(value) : null;
  if (dateOfBirth && (Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > new Date())) return;
  await prisma.employee.update({ where: { id: session.employeeId }, data: { dateOfBirth } });
  revalidatePath("/account");
}
