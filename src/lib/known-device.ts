import "server-only";

import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { derivedKey } from "@/lib/secret-box";

// Remembers that this browser has signed in to an account before, so that someone else hammering
// the account with wrong passwords can't lock its owner out of their own computer.
const COOKIE = "known-device";
const DAYS = 90;

export async function rememberDevice(userId: string) {
  const token = await new SignJWT({ knownUserId: userId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime(`${DAYS}d`).sign(derivedKey("known-device"));
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: DAYS * 86_400, path: "/" });
}

export async function isKnownDevice(userId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, derivedKey("known-device"), { algorithms: ["HS256"] });
    return payload.knownUserId === userId;
  } catch {
    return false;
  }
}
