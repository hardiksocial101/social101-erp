"use server";

import { redirect } from "next/navigation";
import { record } from "@/lib/audit";
import { allowAttempt, clearAttempts, clientIp } from "@/lib/login-throttle";
import { createClientSession, currentClientUser, endClientSession } from "@/lib/portal-session";
import { checkPassword, hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { NewPasswordSchema } from "@/lib/validations/password";

export type PortalState = { error?: string } | undefined;

const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

export async function portalLogin(_s: PortalState, formData: FormData): Promise<PortalState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 150);
  const password = String(formData.get("password") ?? "");
  const ip = (await clientIp()).slice(0, 45);
  const own = [{ key: `client:${email.slice(0, 120)}`, limit: 8 }];
  if (!(await allowAttempt([...own, { key: `client-ip:${ip}`, limit: 40 }]))) return { error: TOO_MANY };

  const user = await prisma.clientUser.findUnique({ where: { email } });
  if (!user?.active || !(await checkPassword(password, user.passwordHash))) return { error: "Invalid email or password." };
  await clearAttempts(own);
  await prisma.clientUser.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } });
  await record({ name: `${user.email} (client)` }, "SIGN_IN", "Signed in to the client portal");
  await createClientSession(user.id, user.sessionVersion);
  redirect(user.mustChangePassword ? "/portal/password" : "/portal");
}

export async function portalLogout() {
  // Signing out ends it on every device, so a copied cookie stops working too.
  const user = await currentClientUser();
  if (user) await prisma.clientUser.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await endClientSession();
  redirect("/portal/login");
}

export async function portalChangePassword(_s: PortalState, formData: FormData): Promise<PortalState> {
  const user = await currentClientUser();
  if (!user) redirect("/portal/login");
  const key = [{ key: `client-pw:${user.id}`, limit: 8 }];
  if (!(await allowAttempt(key))) return { error: TOO_MANY };
  if (!(await checkPassword(String(formData.get("current") ?? ""), user.passwordHash))) return { error: "Your current password is wrong." };
  const v = NewPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!v.success) return { error: v.error.issues[0]?.message };
  if (await checkPassword(v.data.password, user.passwordHash)) return { error: "Choose a different password." };
  const updated = await prisma.clientUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(v.data.password), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  await clearAttempts(key);
  await createClientSession(updated.id, updated.sessionVersion);
  redirect("/portal");
}
