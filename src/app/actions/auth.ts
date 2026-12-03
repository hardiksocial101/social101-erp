"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canSignIn } from "@/lib/account";
import { allowAttempt, clearAttempts, clientIp } from "@/lib/login-throttle";
import { clearPendingLogin, pendingAccount, setPendingLogin } from "@/lib/pending-login";
import { prisma } from "@/lib/prisma";
import { seal, unseal } from "@/lib/secret-box";
import { deleteSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { completeSignIn } from "@/lib/sign-in";
import { hashBackupCode, matchTotp, newBackupCodes, newTotpSecret } from "@/lib/totp";
import { NewPasswordSchema } from "@/lib/validations/password";

const LoginSchema = z.object({
  email: z.string().trim().email({ message: "Enter a valid email." }),
  password: z.string().min(1, { message: "Password is required." }),
});

export type LoginState = { error?: string } | undefined;
export type EnrollState = { error?: string; backupCodes?: string[] } | undefined;

const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";
const EXPIRED = "Your sign-in timed out. Go back and enter your password again.";

/** Step one: the password. Accounts with two-step sign-in then need a code before any session starts. */
export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const validated = LoginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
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
    return { error: TOO_MANY };
  }

  let user = await prisma.user.findUnique({ where: { email }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user) || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "Invalid email or password." };
  }
  await clearAttempts(ownRules);

  // Emergency way back in for the owner after a lost phone and lost recovery codes. It needs access
  // to the hosting settings. Remove the setting as soon as the new phone is set up.
  if (process.env.MFA_RESET_EMAIL?.trim().toLowerCase() === user.email.toLowerCase() && user.totpEnabledAt) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { totpSecret: null, totpEnabledAt: null, backupCodes: null, sessionVersion: { increment: 1 } },
      include: { employee: true },
    });
  }

  await deleteSession();
  const pending = { pendingUserId: user.id, version: user.sessionVersion };
  if (user.totpEnabledAt) {
    await setPendingLogin({ ...pending, verified: false });
    redirect("/login/verify");
  }
  if ((await getSettings()).requireTwoStep) {
    await prisma.user.update({ where: { id: user.id }, data: { totpPendingSecret: seal(newTotpSecret()) } });
    await setPendingLogin({ ...pending, verified: false });
    redirect("/login/authenticator");
  }
  // Two-step sign-in is optional and this person hasn't turned it on.
  await setPendingLogin({ ...pending, verified: true });
  await completeSignIn(user.id);
}

async function codeAttemptAllowed(userId: string) {
  const ip = (await clientIp()).slice(0, 45);
  const rules = [{ key: `code:${userId}`, limit: 6 }];
  return { ok: await allowAttempt([...rules, { key: `code-ip:${ip}`, limit: 60 }]), rules };
}

/** Step two for people who have an authenticator: a 6-digit code, or a recovery code. */
export async function verifyCode(_state: LoginState, formData: FormData): Promise<LoginState> {
  const current = await pendingAccount();
  if (!current?.user.totpSecret) return { error: EXPIRED };
  const { user, pending } = current;

  const { ok, rules } = await codeAttemptAllowed(user.id);
  if (!ok) return { error: TOO_MANY };

  const entered = String(formData.get("code") ?? "").replace(/\s/g, "");
  let accepted = false;

  if (/^\d{6}$/.test(entered)) {
    const step = matchTotp(unseal(user.totpSecret!), entered, user.totpLastStep);
    if (step !== null) {
      // Conditional, so the same code can't be accepted twice by parallel requests.
      const used = await prisma.user.updateMany({ where: { id: user.id, totpLastStep: { lt: step } }, data: { totpLastStep: step } });
      accepted = used.count === 1;
    }
  } else if (user.backupCodes) {
    const codes: string[] = JSON.parse(user.backupCodes);
    const hash = hashBackupCode(entered);
    if (codes.includes(hash)) {
      const used = await prisma.user.updateMany({
        where: { id: user.id, backupCodes: user.backupCodes },
        data: { backupCodes: JSON.stringify(codes.filter((c) => c !== hash)) },
      });
      accepted = used.count === 1;
    }
  }

  if (!accepted) return { error: "That code didn't work. Check your authenticator app and try again." };
  await clearAttempts(rules);
  await setPendingLogin({ ...pending, verified: true });
  await completeSignIn(user.id);
}

/** First sign-in: prove the authenticator was set up by entering a code from it. */
export async function confirmAuthenticator(_state: EnrollState, formData: FormData): Promise<EnrollState> {
  const current = await pendingAccount();
  if (!current?.user.totpPendingSecret || current.user.totpEnabledAt) return { error: EXPIRED };
  const { user, pending } = current;

  const { ok, rules } = await codeAttemptAllowed(user.id);
  if (!ok) return { error: TOO_MANY };

  const secret = unseal(user.totpPendingSecret!);
  const step = matchTotp(secret, String(formData.get("code") ?? "").replace(/\s/g, ""), 0);
  if (step === null) return { error: "That code didn't match. Wait for the next code in your app and try again." };

  const backupCodes = newBackupCodes();
  const saved = await prisma.user.updateMany({
    where: { id: user.id, totpEnabledAt: null, totpPendingSecret: user.totpPendingSecret },
    data: {
      totpSecret: seal(secret),
      totpPendingSecret: null,
      totpEnabledAt: new Date(),
      totpLastStep: step,
      backupCodes: JSON.stringify(backupCodes.map(hashBackupCode)),
    },
  });
  if (saved.count === 0) return { error: EXPIRED };

  await clearAttempts(rules);
  await setPendingLogin({ ...pending, verified: true });
  return { backupCodes };
}

export async function finishSignIn() {
  const current = await pendingAccount();
  if (!current?.pending.verified) redirect("/login");
  await completeSignIn(current.user.id);
}

/** Replaces a password that someone else chose, before the first session starts. */
export async function chooseNewPassword(_state: LoginState, formData: FormData): Promise<LoginState> {
  const current = await pendingAccount();
  if (!current?.pending.verified || !current.user.mustChangePassword) return { error: EXPIRED };
  const { user, pending } = current;

  const validated = NewPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!validated.success) return { error: validated.error.issues[0]?.message };
  if (await bcrypt.compare(validated.data.password, user.passwordHash)) {
    return { error: "Choose a password different from the one you were given." };
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(validated.data.password, 10),
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
    },
  });
  await setPendingLogin({ ...pending, version: updated.sessionVersion });
  await completeSignIn(user.id);
}

export async function logout() {
  await deleteSession();
  await clearPendingLogin();
  redirect("/login");
}
