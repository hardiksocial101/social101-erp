import "server-only";

import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";

/**
 * Starts today's to-do list with whatever was left unticked on the last day that had a list.
 * Runs once a day per person: once today's list exists, nothing more is moved. The list starts
 * as a draft, so the morning plan still has to be confirmed. Each item keeps the day it was
 * first planned, so it can be shown as carried over.
 */
export async function carryForward(employeeId: string) {
  const today = dateOnly();
  if (await prisma.dailyTodoList.findUnique({ where: { employeeId_date: { employeeId, date: today } }, select: { id: true } })) return;

  const last = await prisma.dailyTodoList.findFirst({
    where: { employeeId, date: { lt: today } },
    orderBy: { date: "desc" },
    include: { items: { where: { completed: false }, orderBy: { order: "asc" }, include: { task: { select: { status: true } } } } },
  });
  // A project task finished some other way since then is no longer pending.
  const pending = (last?.items ?? []).filter((i) => !i.taskId || (i.task && i.task.status !== "DONE"));
  if (!last || !pending.length) return;

  try {
    await prisma.dailyTodoList.create({
      data: {
        employeeId,
        date: today,
        items: { create: pending.map((i, order) => ({ description: i.description, taskId: i.taskId, clientId: i.clientId, carriedFrom: i.carriedFrom ?? last.date, order })) },
      },
    });
  } catch {
    // Another request made today's list at the same moment; that one stands.
  }
}
