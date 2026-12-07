import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";
import { cookies, headers } from "next/headers";
import { derivedKey } from "@/lib/secret-box";

// "Sign in with Google" (OpenID Connect, authorization code with PKCE). Google only proves which
// email address someone owns; the app still decides who may sign in, by matching that address to
// an existing staff account. Nobody can create an account this way.

// A local stand-in for Google, for testing on this computer only. Ignored in the built app.
const stand_in = process.env.NODE_ENV !== "production" ? process.env.GOOGLE_OIDC_TEST_BASE?.replace(/\/+$/, "") : undefined;

const AUTHORIZE = stand_in ? `${stand_in}/auth` : "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = stand_in ? `${stand_in}/token` : "https://oauth2.googleapis.com/token";
const ISSUERS = stand_in ? [stand_in] : ["https://accounts.google.com", "accounts.google.com"];
const keys = createRemoteJWKSet(new URL(stand_in ? `${stand_in}/certs` : "https://www.googleapis.com/oauth2/v3/certs"));

const COOKIE = "google-login";
const MINUTES = 10;

export const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

const random = () => randomBytes(32).toString("base64url");

/** Where Google sends people back. Behind the host's proxy only APP_URL is certain to be right. */
async function returnAddress() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  const origin = process.env.APP_URL?.replace(/\/+$/, "") || `${proto}://${h.get("host")}`;
  return `${origin}/api/auth/google/callback`;
}

type Attempt = { state: string; nonce: string; verifier: string; redirectUri: string };

/** The Google address to send the browser to. Remembers, for ten minutes, what to expect back. */
export async function googleStartUrl() {
  const attempt: Attempt = { state: random(), nonce: random(), verifier: random(), redirectUri: await returnAddress() };
  const token = await new SignJWT(attempt).setProtectedHeader({ alg: "HS256" }).setExpirationTime(`${MINUTES}m`).sign(derivedKey(COOKIE));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // sent when Google redirects back
    maxAge: MINUTES * 60,
    path: "/api/auth/google",
  });
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: attempt.redirectUri,
    response_type: "code",
    scope: "openid email",
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash("sha256").update(attempt.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/**
 * The verified email address Google vouches for, or null. Checks that the reply belongs to the
 * attempt this browser started, that Google signed it for this app, and that Google has
 * confirmed the address.
 */
export async function googleEmail(params: URLSearchParams): Promise<string | null> {
  const store = await cookies();
  const saved = store.get(COOKIE)?.value;
  store.set(COOKIE, "", { maxAge: 0, path: "/api/auth/google" }); // each attempt is used once
  if (!saved || !googleReady()) return null;
  let attempt: Attempt;
  try {
    attempt = (await jwtVerify(saved, derivedKey(COOKIE), { algorithms: ["HS256"] })).payload as unknown as Attempt;
  } catch {
    return null;
  }
  const code = params.get("code");
  if (!code || params.get("state") !== attempt.state) return null;

  try {
    const response = await fetch(TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: attempt.redirectUri,
        grant_type: "authorization_code",
        code_verifier: attempt.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) {
      console.error("Google sign-in: the code exchange failed with status", response.status);
      return null;
    }
    const idToken = ((await response.json()) as { id_token?: string }).id_token;
    if (!idToken) return null;
    const { payload } = await jwtVerify(idToken, keys, { issuer: ISSUERS, audience: process.env.GOOGLE_CLIENT_ID!.trim() });
    if (payload.nonce !== attempt.nonce || payload.email_verified !== true || typeof payload.email !== "string") return null;
    return payload.email.slice(0, 150);
  } catch (error) {
    console.error("Google sign-in failed:", error instanceof Error ? error.message : error);
    return null;
  }
}
