import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

const DAYS = 90;

export function newReviewToken() {
  return randomBytes(32).toString("base64url");
}

export const reviewLinkExpiry = () => new Date(Date.now() + DAYS * 86_400_000);

/** The link and its client, or null if the token is unknown, switched off or out of date. */
export async function activeReviewLink(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const link = await prisma.reviewLink.findUnique({ where: { token }, include: { client: true } });
  if (!link || link.revokedAt || (link.expiresAt && link.expiresAt < new Date())) return null;
  if (!link.lastUsedAt || Date.now() - link.lastUsedAt.getTime() > 600_000) await prisma.reviewLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } });
  return link;
}
