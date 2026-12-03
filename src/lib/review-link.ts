import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

export function newReviewToken() {
  return randomBytes(32).toString("base64url");
}

/** The link and its client, or null if the token is unknown or has been switched off. */
export async function activeReviewLink(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const link = await prisma.reviewLink.findUnique({ where: { token }, include: { client: true } });
  return link && !link.revokedAt ? link : null;
}
