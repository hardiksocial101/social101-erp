import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/prisma";

const ID = "singleton";

/** Company-wide settings, read once per request. */
export const getSettings = cache(async () => {
  return (
    (await prisma.companySettings.findUnique({ where: { id: ID } })) ??
    (await prisma.companySettings.upsert({ where: { id: ID }, update: {}, create: { id: ID, name: "Social101" } }))
  );
});
