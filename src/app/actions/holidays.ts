"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/dal";

const HolidaySchema = z.object({
  name: z.string().trim().min(1, { message: "Name is required." }).max(120, { message: "Keep the name under 120 characters." }),
  date: z.string().trim().min(1, { message: "Date is required." }),
  isOptional: z.coerce.boolean().optional(),
});

export type HolidayActionState = { error?: string } | undefined;

export async function createHoliday(_state: HolidayActionState, formData: FormData): Promise<HolidayActionState> {
  await requireRole(["ADMIN", "HR"]);

  const validated = HolidaySchema.safeParse({
    name: formData.get("name"),
    date: formData.get("date"),
    isOptional: formData.get("isOptional") === "on",
  });
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  }

  const { name } = validated.data;
  const date = new Date(validated.data.date);
  if (await prisma.holiday.findUnique({ where: { name_date: { name, date } } })) return { error: "That holiday is already on the calendar for this date." };
  await prisma.holiday.create({ data: { name, date, isOptional: validated.data.isOptional ?? false } });

  revalidatePath("/holidays");
}

export async function deleteHoliday(holidayId: string) {
  await requireRole(["ADMIN", "HR"]);
  await prisma.holiday.delete({ where: { id: holidayId } });
  revalidatePath("/holidays");
}
