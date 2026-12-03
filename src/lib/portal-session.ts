import "server-only";

import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { derivedKey } from "@/lib/secret-box";

// Client sign-ins use their own cookie and signing key, so a client session can never act as staff.
const COOKIE = "client-session";
const DAYS = 3;

export async function createClientSession(userId: string, version: number) {
  const token = await new SignJWT({ clientUserId: userId, v: version })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${DAYS}d`)
    .sign(derivedKey("client-session"));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: DAYS * 24 * 60 * 60,
    path: "/",
  });
}

export async function endClientSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentClientUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, derivedKey("client-session"), { algorithms: ["HS256"] });
    const user = await prisma.clientUser.findUnique({ where: { id: String(payload.clientUserId) }, include: { client: true } });
    return user?.active && user.sessionVersion === payload.v ? user : null;
  } catch {
    return null;
  }
}

/** For portal pages: signed in, and past the forced password change. */
export async function requireClientUser() {
  const user = await currentClientUser();
  if (!user) redirect("/portal/login");
  if (user.mustChangePassword) redirect("/portal/password");
  return user;
}
