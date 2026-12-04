"use server";

// The festivals and special days list, and turning those days into client content.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { PostFormat } from "@/lib/content";
import { requireRole } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { addStandardDays } from "@/lib/days";
import { SECTORS } from "@/lib/festivals";
import { field, readForm } from "@/lib/forms";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

const refresh = () => {
  revalidatePath("/festivals", "layout");
  revalidatePath("/content");
};

const DaySchema = {
  name: field.required(120, "Name the day."),
  date: field.date,
  kind: z.enum(["FESTIVAL", "NATIONAL", "OBSERVANCE"]),
  note: field.text(500),
};

export async function saveDay(dayId: string | null, _s: State, formData: FormData): Promise<State> {
  await requireModule("festivals");
  const v = readForm(DaySchema, formData);
  if (!v.ok) return { error: v.error };
  const known = new Set<string>(SECTORS.map(([key]) => key));
  const sectors = formData.getAll("sectors").map(String).filter((s) => known.has(s));
  const data = { name: v.data.name, date: new Date(v.data.date), kind: v.data.kind, note: v.data.note || null, sectors: sectors.length ? `,${sectors.join(",")},` : null, check: formData.get("check") === "on" };
  const clash = await prisma.festival.findUnique({ where: { date_name: { date: data.date, name: data.name } } });
  if (clash && clash.id !== dayId) return { error: "That day is already on the list for this date." };
  if (dayId) await prisma.festival.update({ where: { id: dayId }, data });
  else await prisma.festival.create({ data });
  refresh();
  return { ok: true, message: dayId ? "Saved." : `${data.name} added on ${formatDate(data.date)}.` };
}

export async function removeDay(dayId: string) {
  await requireModule("festivals");
  await requireRole(["ADMIN", "HR", "MANAGER"]);
  await prisma.festival.deleteMany({ where: { id: dayId } });
  refresh();
  redirect("/festivals");
}

export async function restoreStandardDays() {
  await requireModule("festivals");
  await requireRole(["ADMIN", "HR", "MANAGER"]);
  await addStandardDays();
  refresh();
}

/** Creates a draft post for every chosen day on every chosen client's calendar, skipping ones already there. */
export async function planDays(_s: State, formData: FormData): Promise<State> {
  const session = await requireModule("festivals");
  const mine = new Set((await workClients(session)).map((c) => c.id));
  const clientIds = [...new Set(formData.getAll("clientId").map(String))].filter((id) => mine.has(id));
  const dayIds = [...new Set(formData.getAll("dayId").map(String))];
  if (!clientIds.length) return { error: "Choose at least one client you work on." };
  if (!dayIds.length) return { error: "Tick at least one day." };
  const asked = String(formData.get("format"));
  const format = (PostFormat as readonly string[]).includes(asked) ? asked : "POST";
  const days = await prisma.festival.findMany({ where: { id: { in: dayIds } }, orderBy: { date: "asc" } });
  if (days.length * clientIds.length > 200) return { error: "That's more than 200 drafts at once. Choose fewer days or clients." };

  const existing = await prisma.socialPost.findMany({
    where: { clientId: { in: clientIds }, scheduledFor: { in: days.map((d) => d.date) } },
    select: { clientId: true, scheduledFor: true, title: true },
  });
  const taken = new Set(existing.map((p) => `${p.clientId}|${p.scheduledFor.getTime()}|${p.title}`));
  let made = 0;
  for (const clientId of clientIds) {
    for (const day of days) {
      if (taken.has(`${clientId}|${day.date.getTime()}|${day.name}`)) continue;
      await prisma.socialPost.create({
        data: {
          clientId,
          title: day.name,
          caption: "",
          platforms: "INSTAGRAM",
          format,
          scheduledFor: day.date,
          createdById: session.employeeId,
          // The suggested angle stays internal; clients never see it.
          ...(day.note && { activity: { create: { kind: "COMMENT", body: `Content idea: ${day.note}${day.check ? " (confirm the date)" : ""}`, authorId: session.employeeId } } }),
        },
      });
      made++;
    }
  }
  refresh();
  const skipped = days.length * clientIds.length - made;
  return { ok: true, message: `${made} ${made === 1 ? "draft" : "drafts"} added to the content calendar${skipped ? `; ${skipped} already there` : ""}.` };
}

export async function dayToIdea(dayId: string, formData: FormData) {
  const session = await requireModule("festivals");
  const day = await prisma.festival.findUnique({ where: { id: dayId } });
  if (!day) return;
  const asked = String(formData.get("clientId") ?? "");
  const clientId = (await workClients(session)).some((c) => c.id === asked) ? asked : null;
  const title = `${day.name} · ${formatDate(day.date)}`;
  if (!(await prisma.idea.findFirst({ where: { title, clientId } }))) {
    await prisma.idea.create({ data: { title, body: day.note, clientId, authorId: session.employeeId } });
  }
  revalidatePath("/ideas");
  redirect(clientId ? `/ideas?client=${clientId}` : "/ideas?client=company");
}
