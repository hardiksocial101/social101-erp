"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";

export type TodoPlanState = { error?: string } | undefined;

export async function submitTodoList(_state: TodoPlanState, formData: FormData): Promise<TodoPlanState> {
  const session = await verifySession();
  const today = dateOnly();

  const items = formData
    .getAll("item")
    .map((v) => String(v).trim())
    .filter(Boolean);

  if (items.length === 0) {
    return { error: "Add at least one task for today." };
  }

  await prisma.$transaction(async (tx) => {
    const list = await tx.dailyTodoList.upsert({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
      update: { submittedAt: new Date() },
      create: { employeeId: session.employeeId, date: today, submittedAt: new Date() },
    });
    await tx.dailyTodoItem.deleteMany({ where: { todoListId: list.id } });
    await tx.dailyTodoItem.createMany({
      data: items.map((description, order) => ({ todoListId: list.id, description, order })),
    });
  });

  // The whole app unlocks, so every cached page is refreshed.
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
