import "server-only";

import { prisma } from "@/lib/prisma";

/** Gives an employee the standard allowance for any leave type they have no balance for that year. */
export async function ensureLeaveBalances(employeeId: string, year: number) {
  const [types, existing] = await Promise.all([
    prisma.leaveType.findMany(),
    prisma.leaveBalance.findMany({ where: { employeeId, year }, select: { leaveTypeId: true } }),
  ]);
  const have = new Set(existing.map((b) => b.leaveTypeId));

  for (const type of types.filter((t) => !have.has(t.id))) {
    await prisma.leaveBalance.upsert({
      where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: type.id, year } },
      update: {},
      create: { employeeId, leaveTypeId: type.id, year, allocated: type.defaultDaysPerYear },
    });
  }
}
