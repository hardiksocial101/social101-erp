import "server-only";

import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { derivedKey } from "@/lib/secret-box";

// Held between the password and the code. It is signed with its own key and has no `userId`
// field, so it can never be mistaken for a signed-in session.
const COOKIE = "pending-login";
const MINUTES = 10;

export type PendingLogin = {
  pendingUserId: string;
  version: number;
  verified: boolean; // true once the authenticator code has been accepted
};

export async function setPendingLogin(pending: PendingLogin) {
  const token = await new SignJWT(pending)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${MINUTES}m`)
    .sign(derivedKey("pending-login"));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MINUTES * 60,
    path: "/",
  });
}

export async function getPendingLogin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, derivedKey("pending-login"), { algorithms: ["HS256"] });
    return payload as unknown as PendingLogin;
  } catch {
    return null;
  }
}

export async function clearPendingLogin() {
  (await cookies()).delete(COOKIE);
}

/** The account part-way through signing in, or null if there is none or it has since changed. */
export async function pendingAccount() {
  const pending = await getPendingLogin();
  if (!pending) return null;
  const { prisma } = await import("@/lib/prisma");
  const user = await prisma.user.findUnique({ where: { id: pending.pendingUserId }, include: { employee: true } });
  if (!user || user.sessionVersion !== pending.version) return null;
  return { pending, user };
}
