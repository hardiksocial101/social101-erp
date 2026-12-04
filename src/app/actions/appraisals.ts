"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/access";
import { periodRange, scorecards, THANKS_PER_WEEK, thanksWeekStart } from "@/lib/appraisal";
import { requireRole } from "@/lib/dal";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

export async function giveThanks(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("appraisals");
  const toId = String(formData.get("toId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!reason) return { error: "Say what they helped with." };
  if (toId === session.employeeId) return { error: "Pick a colleague." };
  const to = await prisma.employee.findFirst({ where: { id: toId, status: { not: "EXITED" } } });
  if (!to) return { error: "Pick a colleague." };
  // Checked and saved together, so two quick sends can't slip past the weekly limit.
  let problem: string | null;
  try {
    problem = await prisma.$transaction(
      async (tx) => {
        const given = await tx.kudos.findMany({ where: { fromId: session.employeeId, createdAt: { gte: thanksWeekStart() } }, select: { toId: true } });
        if (given.length >= THANKS_PER_WEEK) return `You've given your ${THANKS_PER_WEEK} thank-yous for this week. You get new ones on Monday.`;
        if (given.some((k) => k.toId === toId)) return `You've already thanked ${to.firstName} this week.`;
        await tx.kudos.create({ data: { fromId: session.employeeId, toId, reason } });
        return null;
      },
      { isolationLevel: "Serializable" }
    );
  } catch (error) {
    console.error("Thank-you not saved:", error instanceof Error ? error.message : error);
    return { error: "That didn't save. Please try again." };
  }
  if (problem) return { error: problem };
  await notify([toId], { type: "THANKS", title: `${session.name} thanked you`, body: reason, link: "/appraisals" });
  revalidatePath("/appraisals");
  return { ok: true, message: `Thank-you sent to ${to.firstName}.` };
}

export async function saveAppraisal(employeeId: string, periodKey: string, _s: State, formData: FormData): Promise<State> {
  await requireModule("appraisals");
  const session = await requireRole(["ADMIN", "HR"]);
  const period = periodRange(periodKey);
  const person = await prisma.employee.findUnique({ where: { id: employeeId }, include: { user: true } });
  if (!period || !person) return { error: "Appraisal not found." };
  if (session.role !== "ADMIN" && (employeeId === session.employeeId || person.user.role === "ADMIN")) return { error: "An admin has to do this appraisal." };
  const adjustment = Number(formData.get("adjustment") || 0);
  if (!Number.isFinite(adjustment) || Math.abs(adjustment) > 20) return { error: "Adjustments can be at most 20 points either way." };
  const comments = String(formData.get("comments") ?? "").trim().slice(0, 5000);
  if (adjustment !== 0 && !comments) return { error: "Explain the adjustment in the comments." };

  const card = (await scorecards(periodKey, [employeeId])).get(employeeId)!;
  if (card.total === null) return { error: "There's nothing to score in this period." };
  const share = formData.get("share") === "on";
  const key = { employeeId, period: periodKey };
  const existing = await prisma.appraisal.findUnique({ where: { employeeId_period: key } });
  const data = { scores: JSON.stringify(card.parts), total: card.total, adjustment, comments: comments || null, sharedAt: share ? (existing?.sharedAt ?? new Date()) : null };
  await prisma.appraisal.upsert({ where: { employeeId_period: key }, update: data, create: { ...key, ...data } });
  if (share && !existing?.sharedAt) await notify([employeeId], { type: "APPRAISAL", title: `Your appraisal for ${period.label} is ready`, link: "/appraisals" }, session.employeeId);
  revalidatePath("/appraisals", "layout");
  return { ok: true, message: share ? "Saved and shared." : "Saved. Not yet visible to them." };
}

export async function saveAppraisalRules(_s: State, formData: FormData): Promise<State> {
  await requireRole(["ADMIN"]);
  const officeStart = String(formData.get("officeStart") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(officeStart)) return { error: "Enter the office start time." };
  const number = (name: string) => Math.round(Number(formData.get(name)));
  const graceMinutes = number("graceMinutes");
  if (!(graceMinutes >= 0 && graceMinutes <= 180)) return { error: "Grace time must be between 0 and 180 minutes." };
  const weights = {
    weightPunctuality: number("weightPunctuality"),
    weightProductivity: number("weightProductivity"),
    weightClientRating: number("weightClientRating"),
    weightTeamwork: number("weightTeamwork"),
    weightIdeas: number("weightIdeas"),
  };
  const values = Object.values(weights);
  if (values.some((w) => !(w >= 0 && w <= 100)) || values.reduce((s, w) => s + w, 0) !== 100) return { error: "The five weights must add up to 100." };
  await getSettings();
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { officeStart, graceMinutes, ...weights } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
