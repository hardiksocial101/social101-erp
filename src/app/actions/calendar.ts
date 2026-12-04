"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { aiConfigured, aiErrorMessage, writeMeetingNotes } from "@/lib/ai";
import { canEditEvent, canSeeEvent } from "@/lib/calendar";
import { formatDate, formatDateTime } from "@/lib/date";
import { field, readForm } from "@/lib/forms";
import { fromIstInput } from "@/lib/ist";
import { notify } from "@/lib/notify";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const EventSchema = {
  title: field.required(150, "Give it a title."),
  kind: z.enum(["MEETING", "WORK", "PERSONAL"]),
  startsAt: field.required(20, "Pick a start time."),
  endsAt: field.required(20, "Pick an end time."),
  location: field.text(190),
  meetUrl: field.link,
  agenda: field.text(4000),
};

async function loadEvent(id: string) {
  return prisma.calendarEvent.findUnique({ where: { id }, include: { attendees: true } });
}

export async function saveEvent(eventId: string | null, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("calendar");
  const v = readForm(EventSchema, formData);
  if (!v.ok) return { error: v.error };
  const startsAt = fromIstInput(v.data.startsAt);
  const endsAt = fromIstInput(v.data.endsAt);
  if (!startsAt || !endsAt || endsAt <= startsAt) return { error: "The end must be after the start." };

  const existing = eventId ? await loadEvent(eventId) : null;
  if (eventId && (!existing || !canEditEvent(session, existing))) return { error: "You can't change this event." };

  // Admins and HR may put things on someone else's calendar, such as the CEO's.
  const wantedOwner = String(formData.get("ownerId") ?? "");
  const ownerId = !existing && wantedOwner && (session.role === "ADMIN" || session.role === "HR") ? wantedOwner : (existing?.ownerId ?? session.employeeId);
  const invited = (
    await prisma.employee.findMany({ where: { id: { in: formData.getAll("attendees").map(String) }, status: { not: "EXITED" } }, select: { id: true } })
  ).map((e) => e.id).filter((id) => id !== ownerId);

  const data = {
    title: v.data.title,
    kind: v.data.kind,
    startsAt,
    endsAt,
    location: v.data.location || null,
    meetUrl: v.data.meetUrl || null,
    agenda: v.data.agenda || null,
    isPrivate: formData.get("isPrivate") === "on",
  };
  const event = existing
    ? await prisma.calendarEvent.update({ where: { id: existing.id }, data: { ...data, attendees: { deleteMany: {}, create: invited.map((employeeId) => ({ employeeId })) } } })
    : await prisma.calendarEvent.create({ data: { ...data, ownerId, attendees: { create: invited.map((employeeId) => ({ employeeId })) } } });

  const moved = existing && existing.startsAt.getTime() !== startsAt.getTime();
  const before = new Set(existing?.attendees.map((a) => a.employeeId));
  const tell = existing && !moved ? invited.filter((id) => !before.has(id)) : [...invited, ownerId];
  await notify(tell, { type: "EVENT", title: `${moved ? "Moved" : "Invitation"}: ${event.title}`, body: formatDateTime(startsAt), link: `/calendar/${event.id}` }, session.employeeId);
  revalidatePath("/calendar", "layout");
  if (!existing) redirect(`/calendar/${event.id}`);
  return { ok: true };
}

export async function deleteEvent(eventId: string) {
  const session = await requireModule("calendar");
  const event = await loadEvent(eventId);
  if (!event || !canEditEvent(session, event)) return;
  await prisma.calendarEvent.delete({ where: { id: eventId } });
  await notify(event.attendees.map((a) => a.employeeId), { type: "EVENT", title: `Cancelled: ${event.title}`, body: formatDateTime(event.startsAt), link: "/calendar" }, session.employeeId);
  redirect("/calendar");
}

export async function saveNotes(eventId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("calendar");
  const event = await loadEvent(eventId);
  if (!event || !canSeeEvent(session, event)) return { error: "Meeting not found." };
  let transcript = String(formData.get("transcript") ?? "").trim();
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > 1024 * 1024) return { error: "The transcript file must be 1 MB or smaller." };
    transcript = (await file.text()).trim();
  }
  if (transcript.length > 400_000) return { error: "That transcript is too long." };
  const summary = String(formData.get("summary") ?? "").trim().slice(0, 20_000);
  await prisma.calendarEvent.update({ where: { id: eventId }, data: { transcript: transcript || null, summary: summary || null } });
  revalidatePath(`/calendar/${eventId}`);
  return { ok: true };
}

export async function resetCalendarFeed() {
  const session = await requireModule("calendar");
  await prisma.employee.update({ where: { id: session.employeeId }, data: { calendarToken: randomBytes(24).toString("base64url"), calendarUsedAt: new Date() } });
  revalidatePath("/calendar");
}

export async function generateNotes(eventId: string): Promise<State> {
  const session = await requireModule("calendar");
  const event = await prisma.calendarEvent.findUnique({ where: { id: eventId }, include: { owner: true, attendees: { include: { employee: true } } } });
  if (!event || !canSeeEvent(session, event)) return { error: "Meeting not found." };
  if (!aiConfigured()) return { error: "AI notes aren't switched on yet." };
  if (!event.transcript) return { error: "Add the transcript first." };
  try {
    const notes = await writeMeetingNotes({
      title: event.title,
      date: formatDate(event.startsAt),
      people: [event.owner, ...event.attendees.map((a) => a.employee)].map((e) => `${e.firstName} ${e.lastName}`),
      transcript: event.transcript,
    });
    const lines = [notes.summary];
    if (notes.decisions.length) lines.push("", "Decisions", ...notes.decisions.map((d) => `• ${d}`));
    if (notes.actionItems.length) {
      lines.push("", "Action items", ...notes.actionItems.map((a) => `- ${a.task}${a.owner ? ` — ${a.owner}` : ""}${a.due ? ` (by ${a.due})` : ""}`));
    }
    await prisma.calendarEvent.update({ where: { id: eventId }, data: { summary: lines.join("\n").slice(0, 20_000) } });
  } catch (error) {
    return { error: aiErrorMessage(error) };
  }
  revalidatePath(`/calendar/${eventId}`);
  return { ok: true };
}

/** Turns ticked action items from the notes into tasks, in the client's meeting follow-ups project. */
export async function createFollowUps(eventId: string, _s: State, formData: FormData): Promise<State> {
  const session = await requireModule("calendar");
  const event = await prisma.calendarEvent.findUnique({ where: { id: eventId }, include: { owner: true, attendees: { include: { employee: true } } } });
  if (!event || !canSeeEvent(session, event)) return { error: "Meeting not found." };
  const clientId = String(formData.get("clientId") ?? "");
  if (!(await workClients(session)).some((c) => c.id === clientId)) return { error: "Pick a client you work on." };
  const items = formData.getAll("item").map((i) => String(i).trim().slice(0, 190)).filter(Boolean).slice(0, 30);
  if (!items.length) return { error: "Tick at least one action item." };

  const people = [event.owner, ...event.attendees.map((a) => a.employee)];
  const project =
    (await prisma.project.findFirst({ where: { clientId, name: "Meeting follow-ups" } })) ??
    (await prisma.project.create({ data: { clientId, name: "Meeting follow-ups", ownerId: session.employeeId } }));

  for (const item of items) {
    // Notes list each item as "task — owner (by YYYY-MM-DD)".
    const due = item.match(/\(by (\d{4}-\d{2}-\d{2})\)$/)?.[1];
    const [title, ownerName] = item.replace(/\s*\(by \d{4}-\d{2}-\d{2}\)$/, "").split(" — ");
    const owner = people.find((p) => ownerName && `${p.firstName} ${p.lastName}`.toLowerCase().startsWith(ownerName.trim().toLowerCase()));
    const assigneeId = owner?.id ?? session.employeeId;
    await prisma.projectMember.upsert({ where: { projectId_employeeId: { projectId: project.id, employeeId: assigneeId } }, update: {}, create: { projectId: project.id, employeeId: assigneeId } });
    const task = await prisma.task.create({
      data: { projectId: project.id, title, description: `From the meeting “${event.title}” on ${formatDate(event.startsAt)}.`, dueDate: due ? new Date(due) : null, createdById: session.employeeId, assignees: { create: { employeeId: assigneeId } } },
    });
    await notify([assigneeId], { type: "TASK_ASSIGNED", title: "You were assigned a task", body: title, link: `/tasks/${task.id}` }, session.employeeId);
  }
  revalidatePath("/tasks");
  return { ok: true, message: `${items.length} ${items.length === 1 ? "task" : "tasks"} created.` };
}
