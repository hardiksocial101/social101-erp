"use server";

// Strategists request shoots; the production head dates them, assigns the crew and records costs, as can accounts.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { isWebAddress } from "@/lib/agency";
import { canHandleShootCosts, canRunProduction, clientAccess, productionHeadIds } from "@/lib/client-access";
import { formatDate } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

export type ShootState = { error?: string; ok?: boolean } | undefined;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";

function refresh(id: string) {
  revalidatePath(`/shoots/${id}`);
  revalidatePath("/shoots");
  revalidatePath("/deliverables");
}

export async function requestShoot(_state: ShootState, formData: FormData): Promise<ShootState> {
  const session = await requireModule("shoots");
  const v = z
    .object({
      clientId: z.string().min(1, "Choose a client."),
      title: z.string().trim().min(1, "Give the shoot a title.").max(150),
      brief: z.string().trim().max(5000),
      location: z.string().trim().max(190),
      preferredDate: z.union([z.literal(""), day]),
    })
    .safeParse(Object.fromEntries(["clientId", "title", "brief", "location", "preferredDate"].map((k) => [k, formData.get(k) ?? ""])));
  if (!v.success) return { error: first(v.error) };
  const a = await clientAccess(session, v.data.clientId);
  if (!a?.canWork && !(await canRunProduction(session))) return { error: "You aren't on this client's team." };

  const { brief, location, preferredDate, ...rest } = v.data;
  const shoot = await prisma.shoot.create({
    data: { ...rest, brief: brief || null, location: location || null, preferredDate: preferredDate ? new Date(preferredDate) : null, requestedById: session.employeeId },
  });
  await notify(await productionHeadIds(), { type: "SHOOT", title: `Shoot requested: ${shoot.title}`, body: a?.client.name, link: `/shoots/${shoot.id}` }, session.employeeId);
  revalidatePath("/shoots");
  redirect(`/shoots/${shoot.id}`);
}

export async function scheduleShoot(shootId: string, _state: ShootState, formData: FormData): Promise<ShootState> {
  const session = await requireModule("shoots");
  if (!(await canRunProduction(session))) return { error: "Only the production head can schedule shoots." };
  const v = z
    .object({
      date: day,
      startTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.")]),
      location: z.string().trim().max(190),
    })
    .safeParse({ date: formData.get("date"), startTime: formData.get("startTime") ?? "", location: formData.get("location") ?? "" });
  if (!v.success) return { error: first(v.error) };
  const crew = [...new Set(formData.getAll("crew").map(String))];
  if (crew.length === 0) return { error: "Assign at least one crew member." };
  const date = new Date(v.data.date);

  // Nobody is booked on two shoots the same day without the production head saying so.
  const clashes = await prisma.shootCrew.findMany({
    where: { employeeId: { in: crew }, shoot: { id: { not: shootId }, date, status: "SCHEDULED" } },
    include: { employee: true, shoot: true },
  });
  if (clashes.length && formData.get("allowClash") !== "on") {
    return { error: `Already booked that day: ${clashes.map((c) => `${c.employee.firstName} (${c.shoot.title})`).join(", ")}. Tick "book anyway" to continue.` };
  }

  const shoot = await prisma.shoot.findUnique({ where: { id: shootId }, include: { client: true } });
  if (!shoot || shoot.status === "COMPLETED") return { error: "This shoot can no longer be rescheduled." };
  await prisma.$transaction([
    prisma.shootCrew.deleteMany({ where: { shootId } }),
    prisma.shootCrew.createMany({ data: crew.map((employeeId) => ({ shootId, employeeId })) }),
    prisma.shoot.update({ where: { id: shootId }, data: { date, startTime: v.data.startTime || null, location: v.data.location || null, status: "SCHEDULED" } }),
  ]);
  await notify([shoot.requestedById, shoot.client.teamLeaderId, ...crew], { type: "SHOOT", title: `Shoot on ${formatDate(date)}: ${shoot.title}`, body: shoot.client.name, link: `/shoots/${shootId}` }, session.employeeId);
  refresh(shootId);
  return { ok: true };
}

export async function finishShoot(shootId: string, _state: ShootState, formData: FormData): Promise<ShootState> {
  const session = await requireModule("shoots");
  if (!(await canRunProduction(session))) return { error: "Only the production head can do that." };
  const status = String(formData.get("status"));
  if (status !== "COMPLETED" && status !== "CANCELLED") return { error: "Unknown action." };
  const driveUrl = String(formData.get("driveUrl") ?? "").trim();
  if (!isWebAddress(driveUrl) || driveUrl.length > 1000) return { error: "Links must start with https://" };
  const done = await prisma.shoot.updateMany({
    where: { id: shootId, status: { in: status === "COMPLETED" ? ["SCHEDULED", "COMPLETED"] : ["REQUESTED", "SCHEDULED"] } },
    data: { status, ...(driveUrl && { driveUrl }) },
  });
  if (done.count === 0) return { error: "Schedule the shoot before completing it." };
  const shoot = await prisma.shoot.findUniqueOrThrow({ where: { id: shootId } });
  await notify([shoot.requestedById], { type: "SHOOT", title: `Shoot ${status.toLowerCase()}: ${shoot.title}`, link: `/shoots/${shootId}` }, session.employeeId);
  refresh(shootId);
  return { ok: true };
}

export async function addShootCost(shootId: string, _state: ShootState, formData: FormData): Promise<ShootState> {
  const session = await requireModule("shoots");
  if (!(await canHandleShootCosts(session))) return { error: "Only the production head or accounts record costs." };
  const v = z
    .object({ label: z.string().trim().min(1, "What was it for?").max(150), amount: z.coerce.number().positive("Enter an amount.").max(100_000_000) })
    .safeParse({ label: formData.get("label"), amount: formData.get("amount") });
  if (!v.success) return { error: first(v.error) };
  await prisma.shootCost.create({ data: { shootId, ...v.data } });
  refresh(shootId);
  return { ok: true };
}

export async function removeShootCost(shootId: string, costId: string) {
  const session = await requireModule("shoots");
  if (!(await canHandleShootCosts(session))) return;
  await prisma.shootCost.deleteMany({ where: { id: costId, shootId } });
  refresh(shootId);
}
