"use server";

// Reminders, reimbursement claims, support tickets, ideas and the festival list.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CLAIM_CATEGORIES } from "@/lib/claims";
import { clientAccess } from "@/lib/client-access";
import { requireRole, verifySession } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { STARTER_FESTIVALS } from "@/lib/festivals";
import { field, readForm } from "@/lib/forms";
import { sniffImageType } from "@/lib/images";
import { fromIstInput } from "@/lib/ist";
import { notify } from "@/lib/notify";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { findTicket, STAFF_CATEGORIES, ticketHandlers } from "@/lib/tickets";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

// ----- Reminders -----

export async function createReminder(_s: State, formData: FormData): Promise<State> {
  const session = await verifySession();
  const v = readForm({ title: field.required(150, "What should they remember?"), note: field.text(1000), dueAt: field.required(20, "Pick a date and time."), assigneeId: field.required(40, "Choose who it's for.") }, formData);
  if (!v.ok) return { error: v.error };
  const dueAt = fromIstInput(v.data.dueAt);
  if (!dueAt) return { error: "Pick a date and time." };
  const everyone = v.data.assigneeId === "everyone";
  const people = await prisma.employee.findMany({
    where: { status: { not: "EXITED" }, ...(!everyone && { id: v.data.assigneeId }) },
    select: { id: true },
  });
  if (people.length === 0) return { error: "That person isn't available." };
  await prisma.reminder.createMany({
    data: people.map((p) => ({ title: v.data.title, note: v.data.note || null, dueAt, assigneeId: p.id, createdById: session.employeeId })),
  });
  await notify(people.map((p) => p.id), { type: "REMINDER_SET", title: `${session.name} set you a reminder: ${v.data.title}`, link: "/reminders" }, session.employeeId);
  revalidatePath("/reminders");
  return { ok: true, message: "Reminder set." };
}

export async function completeReminder(id: string) {
  const session = await verifySession();
  await prisma.reminder.updateMany({ where: { id, assigneeId: session.employeeId, doneAt: null }, data: { doneAt: new Date() } });
  revalidatePath("/reminders");
  revalidatePath("/dashboard");
}

export async function deleteReminder(id: string) {
  const session = await verifySession();
  await prisma.reminder.deleteMany({ where: { id, createdById: session.employeeId } });
  revalidatePath("/reminders");
}

// ----- Reimbursements -----

export async function submitClaim(_s: State, formData: FormData): Promise<State> {
  const session = await verifySession();
  const v = readForm({ category: z.enum(CLAIM_CATEGORIES), amount: field.money, spentOn: field.date, description: field.required(1000, "Describe the expense."), clientId: field.text(40) }, formData);
  if (!v.ok) return { error: v.error };
  if (v.data.amount <= 0) return { error: "Enter the amount spent." };
  if (new Date(v.data.spentOn).getTime() > Date.now() + 86_400_000) return { error: "The expense date is in the future." };

  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) return { error: "Attach the bill or receipt." };
  if (file.size > 4 * 1024 * 1024) return { error: "The receipt must be 4 MB or smaller." };
  const receiptData = new Uint8Array(await file.arrayBuffer());
  const isPdf = receiptData[0] === 0x25 && receiptData[1] === 0x50 && receiptData[2] === 0x44 && receiptData[3] === 0x46;
  const receiptMime = isPdf ? "application/pdf" : sniffImageType(receiptData);
  if (!receiptMime) return { error: "Attach a PDF or a photo (PNG, JPG)." };

  const { clientId, spentOn, ...rest } = v.data;
  await prisma.reimbursement.create({
    data: {
      ...rest,
      spentOn: new Date(spentOn),
      clientId: clientId && (await prisma.client.findUnique({ where: { id: clientId } })) ? clientId : null,
      employeeId: session.employeeId,
      receiptName: file.name.slice(0, 150),
      receiptMime,
      receiptData,
    },
  });
  const hr = await prisma.employee.findMany({ where: { user: { role: { in: ["HR", "ADMIN"] } } }, select: { id: true } });
  await notify(hr.map((p) => p.id), { type: "CLAIM", title: `${session.name} claimed ${rupees(v.data.amount)}`, body: v.data.description, link: "/reimbursements" }, session.employeeId);
  revalidatePath("/reimbursements");
  return { ok: true, message: "Sent to HR." };
}

export async function decideClaim(claimId: string, formData: FormData) {
  const session = await requireRole(["ADMIN", "HR"]);
  const approve = formData.get("decision") === "approve";
  const claim = await prisma.reimbursement.findUnique({ where: { id: claimId } });
  if (!claim || claim.status !== "PENDING") return;
  // Nobody approves their own money, except an admin with no one above them.
  if (claim.employeeId === session.employeeId && session.role !== "ADMIN") return;
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const result = await prisma.reimbursement.updateMany({
    where: { id: claimId, status: "PENDING" },
    data: { status: approve ? "APPROVED" : "REJECTED", decidedById: session.employeeId, decidedAt: new Date(), decisionNote: note || null },
  });
  if (result.count === 0) return;
  await notify([claim.employeeId], {
    type: "CLAIM",
    title: `Your claim of ${rupees(claim.amount)} was ${approve ? "approved" : "rejected"}`,
    body: approve ? "It will be paid with your next salary." : note || undefined,
    link: "/reimbursements",
  });
  revalidatePath("/reimbursements");
}

export async function withdrawClaim(claimId: string) {
  const session = await verifySession();
  await prisma.reimbursement.deleteMany({ where: { id: claimId, employeeId: session.employeeId, status: "PENDING" } });
  revalidatePath("/reimbursements");
}

// ----- Support tickets raised by staff -----

export async function raiseTicket(_s: State, formData: FormData): Promise<State> {
  const session = await verifySession();
  const v = readForm({ audience: z.enum(["HR", "CEO"]), category: z.enum(STAFF_CATEGORIES), subject: field.required(150, "Add a subject."), body: field.required(5000, "Explain what you need.") }, formData);
  if (!v.ok) return { error: v.error };
  const ticket = await prisma.ticket.create({ data: { ...v.data, raisedById: session.employeeId } });
  await notify(await ticketHandlers(v.data.audience, null), { type: "TICKET", title: `Support request: ${ticket.subject}`, body: session.name, link: `/support/${ticket.id}` }, session.employeeId);
  revalidatePath("/support");
  redirect(`/support/${ticket.id}`);
}

export async function replyTicket(ticketId: string, _s: State, formData: FormData): Promise<State> {
  const session = await verifySession();
  const ticket = await findTicket(session, ticketId);
  if (!ticket) return { error: "Ticket not found." };
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const status = String(formData.get("status") ?? "");
  if (!body && !status) return { error: "Write a reply." };
  const handler = ticket.raisedById !== session.employeeId;
  const internal = handler && formData.get("internal") === "on";
  if (body) await prisma.ticketMessage.create({ data: { ticketId, authorId: session.employeeId, body, internal } });
  const nextStatus = ["OPEN", "IN_PROGRESS", "RESOLVED"].includes(status) && (handler || status !== "IN_PROGRESS") ? status : undefined;
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { updatedAt: new Date(), ...(nextStatus && { status: nextStatus }), ...(handler && !ticket.assigneeId && { assigneeId: session.employeeId }) },
  });
  const to = handler ? [ticket.raisedById] : [ticket.assigneeId, ...(ticket.assigneeId ? [] : await ticketHandlers(ticket.audience, ticket.clientId))];
  if (!internal) await notify(to, { type: "TICKET", title: `Update on: ${ticket.subject}`, body: body || nextStatus, link: `/support/${ticketId}` }, session.employeeId);
  revalidatePath(`/support/${ticketId}`);
  revalidatePath("/support");
  return { ok: true, message: "Sent." };
}

// ----- Ideas -----

export async function addIdea(_s: State, formData: FormData): Promise<State> {
  const session = await verifySession();
  const v = readForm({ title: field.required(150, "Name the idea."), body: field.text(4000), clientId: field.text(40) }, formData);
  if (!v.ok) return { error: v.error };
  const client = v.data.clientId ? await prisma.client.findUnique({ where: { id: v.data.clientId }, include: { allocations: true } }) : null;
  await prisma.idea.create({ data: { title: v.data.title, body: v.data.body || null, clientId: client?.id ?? null, authorId: session.employeeId } });
  if (client) {
    const strategists = client.allocations.filter((a) => a.jobRole === "BRAND_STRATEGIST").map((a) => a.employeeId);
    await notify([...strategists, client.teamLeaderId], { type: "IDEA", title: `New idea for ${client.name}: ${v.data.title}`, body: session.name, link: `/ideas?client=${client.id}` }, session.employeeId);
  }
  revalidatePath("/ideas");
  return { ok: true, message: "Idea added." };
}

export async function voteIdea(ideaId: string) {
  const session = await verifySession();
  const key = { ideaId, employeeId: session.employeeId };
  const removed = await prisma.ideaVote.deleteMany({ where: key });
  if (removed.count === 0 && (await prisma.idea.findUnique({ where: { id: ideaId } }))) {
    await prisma.ideaVote.upsert({ where: { ideaId_employeeId: key }, update: {}, create: key });
  }
  revalidatePath("/ideas");
}

/** A strategist turns an idea into a draft post on a client's calendar. */
export async function planIdea(ideaId: string, formData: FormData) {
  const session = await verifySession();
  const idea = await prisma.idea.findUnique({ where: { id: ideaId } });
  const clientId = idea?.clientId ?? String(formData.get("clientId") ?? "");
  const date = String(formData.get("date") ?? "");
  const access = idea && clientId ? await clientAccess(session, clientId) : null;
  if (!idea || idea.status !== "OPEN" || !access?.canWork || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const post = await prisma.socialPost.create({
    data: { clientId, title: idea.title, caption: idea.body ?? "", platforms: "INSTAGRAM", scheduledFor: new Date(date), createdById: session.employeeId },
  });
  await prisma.idea.update({ where: { id: ideaId }, data: { status: "PLANNED", postId: post.id } });
  await notify([idea.authorId], { type: "IDEA", title: `Your idea is on the calendar: ${idea.title}`, body: formatDate(new Date(date)), link: `/content/${post.id}` }, session.employeeId);
  redirect(`/content/${post.id}`);
}

// ----- Festivals -----

export async function loadFestivals() {
  await verifySession();
  for (const [date, name, kind, check] of STARTER_FESTIVALS) {
    const key = { date: new Date(date), name };
    await prisma.festival.upsert({ where: { date_name: key }, update: {}, create: { ...key, kind, check: Boolean(check) } });
  }
  revalidatePath("/festivals");
  revalidatePath("/content");
}

export async function addFestival(_s: State, formData: FormData): Promise<State> {
  await verifySession();
  const v = readForm({ name: field.required(120, "Name it."), date: field.date, kind: z.enum(["FESTIVAL", "NATIONAL", "OBSERVANCE"]), note: field.text(500) }, formData);
  if (!v.ok) return { error: v.error };
  const key = { date: new Date(v.data.date), name: v.data.name };
  await prisma.festival.upsert({ where: { date_name: key }, update: { kind: v.data.kind, note: v.data.note || null, check: false }, create: { ...key, kind: v.data.kind, note: v.data.note || null } });
  revalidatePath("/festivals");
  revalidatePath("/content");
  return { ok: true };
}

export async function confirmFestival(id: string) {
  await verifySession();
  await prisma.festival.updateMany({ where: { id }, data: { check: false } });
  revalidatePath("/festivals");
}

export async function removeFestival(id: string) {
  await requireRole(["ADMIN", "HR", "MANAGER"]);
  await prisma.festival.deleteMany({ where: { id } });
  revalidatePath("/festivals");
}
