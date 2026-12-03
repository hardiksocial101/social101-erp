import "server-only";

import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;

export type ThrottleRule = { key: string; limit: number };

export async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || "unknown";
}

/** Counts this attempt against every rule and returns false once any of them is over its limit. */
export async function allowAttempt(rules: ThrottleRule[]) {
  let allowed = true;
  for (const { key, limit } of rules) {
    await prisma.loginThrottle.deleteMany({
      where: { key, windowStart: { lt: new Date(Date.now() - WINDOW_MS) } },
    });
    const row = await prisma.loginThrottle.upsert({
      where: { key },
      update: { attempts: { increment: 1 } },
      create: { key, attempts: 1 },
    });
    if (row.attempts > limit) allowed = false;
  }
  return allowed;
}

export async function clearAttempts(rules: ThrottleRule[]) {
  await prisma.loginThrottle.deleteMany({ where: { key: { in: rules.map((r) => r.key) } } });
}
