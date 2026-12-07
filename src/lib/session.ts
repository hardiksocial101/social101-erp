import "server-only";

import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

export type Role = "ADMIN" | "HR" | "MANAGER" | "EMPLOYEE" | "ACCOUNTANT" | "BD_EXECUTIVE";

export type SessionPayload = {
  userId: string;
  employeeId: string;
  role: Role;
  name: string;
  version?: number; // must match the account's, or the session is over
  sid?: string; // the signed-in device, see UserSession
};

const secretKey = process.env.SESSION_SECRET;
if (!secretKey) {
  throw new Error("SESSION_SECRET environment variable is not set");
}
const encodedKey = new TextEncoder().encode(secretKey);

const SESSION_COOKIE = "session";
// The cookie outlives any idle period; how long a sign-in really lasts is decided by its
// UserSession row (see sessionLimits), so the browser never ends it on its own.
const SESSION_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

export async function encrypt(payload: SessionPayload & { expiresAt: number }) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(encodedKey);
}

export async function decrypt(session: string | undefined) {
  if (!session) return null;
  try {
    const { payload } = await jwtVerify(session, encodedKey, {
      algorithms: ["HS256"],
    });
    return payload as SessionPayload & { expiresAt: number };
  } catch {
    return null;
  }
}

export async function createSession(payload: SessionPayload) {
  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const session = await encrypt({ ...payload, expiresAt });
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(expiresAt),
    path: "/",
  });
}

export async function getSession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(SESSION_COOKIE)?.value;
  return decrypt(cookie);
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
