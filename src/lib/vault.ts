import "server-only";

import { prisma } from "@/lib/prisma";
import { seal, unseal } from "@/lib/secret-box";
import { configuredKeys, encryptBytes, encryptText, openText, textKeyId } from "@/lib/vault-core";

// Encrypting as data is saved. Nothing is encrypted until an admin has switched the data key on, so
// a mistyped or temporary key in the hosting settings can't capture new records.

/** The key new data is written with, or null while encryption is off. */
export async function writingKey() {
  const active = (await prisma.companySettings.findUnique({ where: { id: "singleton" }, select: { dataKeyId: true } }))?.dataKeyId;
  if (!active) return null;
  const key = configuredKeys().find((k) => k.id === active);
  // Refusing is better than quietly saving salaries in the clear.
  if (!key) throw new Error(`Data key ${active} is switched on but missing from the hosting settings.`);
  return key;
}

export async function protectText(text: string): Promise<string>;
export async function protectText(text: string | null): Promise<string | null>;
export async function protectText(text: string | null) {
  const key = text === null ? null : await writingKey();
  return key ? encryptText(text!, key) : text;
}

export async function protectBytes(bytes: Uint8Array<ArrayBuffer>) {
  const key = await writingKey();
  return key ? encryptBytes(bytes, key) : bytes;
}

// Client logins and authenticator secrets were always encrypted, at first with a key made from
// SESSION_SECRET. They move to the data key once it is on.

export async function sealSecret(text: string) {
  const key = await writingKey();
  if (key) return encryptText(text, key);
  return seal(text);
}

export const openSecret = (stored: string) => (textKeyId(stored) ? openText(stored) : unseal(stored));
