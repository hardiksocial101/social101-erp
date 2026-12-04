"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/access";
import { aiConfigured, aiErrorMessage, answerStaff } from "@/lib/ai";
import { ASSISTANT_INSTRUCTIONS, assistantData } from "@/lib/assistant";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";

const DAILY_LIMIT = 60;

export type AskState = { error?: string; question?: string } | undefined;

export async function askAssistant(_s: AskState, formData: FormData): Promise<AskState> {
  const session = await requireModule("chat");
  const question = String(formData.get("question") ?? "").trim().slice(0, 4000);
  if (!question) return;
  const fail = (error: string) => ({ error, question });
  if (!aiConfigured()) return fail("The assistant isn't switched on yet.");
  const since = new Date(dateOnly().getTime() - 5.5 * 3600_000);
  const asked = await prisma.assistantTurn.count({ where: { employeeId: session.employeeId, role: "user", createdAt: { gte: since } } });
  if (asked >= DAILY_LIMIT) return fail(`You've reached today's limit of ${DAILY_LIMIT} questions.`);

  const earlier = (await prisma.assistantTurn.findMany({ where: { employeeId: session.employeeId, body: { not: "" } }, orderBy: { createdAt: "desc" }, take: 12 })).reverse();
  while (earlier.length && earlier[0].role !== "user") earlier.shift();
  const asOf = new Date();
  try {
    const answer = await answerStaff(ASSISTANT_INSTRUCTIONS, await assistantData(session), [
      ...earlier.map((t) => ({ role: t.role as "user" | "assistant", content: t.body })),
      { role: "user", content: question },
    ]);
    await prisma.assistantTurn.createMany({
      data: [
        { employeeId: session.employeeId, role: "user", body: question, createdAt: asOf },
        { employeeId: session.employeeId, role: "assistant", body: answer.slice(0, 60_000), createdAt: new Date(asOf.getTime() + 1) },
      ],
    });
  } catch (error) {
    return fail(aiErrorMessage(error));
  }
  revalidatePath("/chat/assistant");
}

export async function clearAssistant() {
  const session = await requireModule("chat");
  // Questions asked today are hidden rather than deleted, so clearing doesn't reset the daily limit.
  const since = new Date(dateOnly().getTime() - 5.5 * 3600_000);
  await prisma.assistantTurn.deleteMany({ where: { employeeId: session.employeeId, createdAt: { lt: since } } });
  await prisma.assistantTurn.updateMany({ where: { employeeId: session.employeeId, role: "user" }, data: { body: "" } });
  await prisma.assistantTurn.deleteMany({ where: { employeeId: session.employeeId, role: "assistant" } });
  revalidatePath("/chat/assistant");
}
