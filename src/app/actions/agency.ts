"use server";

// Client onboarding, team allocation, saved logins and monthly deliverables.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { syncClientChannel } from "@/lib/client-chat";
import { DeliverableKind, isWebAddress, JobRole, Service } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { openSecret, sealSecret } from "@/lib/vault";

export type AgencyState = { error?: string; ok?: boolean } | undefined;

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);
const link = text(1000).refine(isWebAddress, "Links must start with https://");
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";
const NO_ACCESS = "You don't have permission to change this client.";

async function access(clientId: string) {
  return clientAccess(await verifySession(), clientId);
}

function refresh(clientId: string) {
  revalidatePath(`/clients/${clientId}`, "layout");
  revalidatePath("/deliverables");
}

const OnboardingSchema = z.object({
  driveFolderUrl: link,
  brief: text(8000),
  goals: text(8000),
});

export async function saveOnboarding(clientId: string, _state: AgencyState, formData: FormData): Promise<AgencyState> {
  await requireModule("clients");
  const a = await access(clientId);
  if (!a?.canSetUp) return { error: NO_ACCESS };
  const v = OnboardingSchema.safeParse({ driveFolderUrl: formData.get("driveFolderUrl") ?? "", brief: formData.get("brief") ?? "", goals: formData.get("goals") ?? "" });
  if (!v.success) return { error: first(v.error) };
  const blank = Object.fromEntries(Object.entries(v.data).map(([k, value]) => [k, value || null]));
  await prisma.client.update({ where: { id: clientId }, data: { ...blank, onboardedAt: a.client.onboardedAt ?? new Date() } });
  refresh(clientId);
  return { ok: true };
}

export async function saveServices(clientId: string, _state: AgencyState, formData: FormData): Promise<AgencyState> {
  await requireModule("clients");
  const a = await access(clientId);
  if (!a?.canSetUp) return { error: NO_ACCESS };
  const chosen = Service.filter((s) => formData.get(`use_${s}`) === "on");
  const rows = [];
  for (const service of chosen) {
    const v = z.object({ goals: text(4000), objectives: text(4000), driveUrl: link }).safeParse({
      goals: formData.get(`goals_${service}`) ?? "",
      objectives: formData.get(`objectives_${service}`) ?? "",
      driveUrl: formData.get(`drive_${service}`) ?? "",
    });
    if (!v.success) return { error: first(v.error) };
    rows.push({ service, goals: v.data.goals || null, objectives: v.data.objectives || null, driveUrl: v.data.driveUrl || null });
  }
  await prisma.$transaction([
    prisma.clientService.deleteMany({ where: { clientId, service: { notIn: chosen } } }),
    ...rows.map(({ service, ...data }) =>
      prisma.clientService.upsert({ where: { clientId_service: { clientId, service } }, update: data, create: { clientId, service, ...data } })
    ),
    prisma.client.update({ where: { id: clientId }, data: { onboardedAt: a.client.onboardedAt ?? new Date() } }),
  ]);
  refresh(clientId);
  return { ok: true };
}

export async function saveTeam(clientId: string, _state: AgencyState, formData: FormData): Promise<AgencyState> {
  const session = await requireModule("clients");
  const a = await clientAccess(session, clientId);
  if (!a?.canSetUp) return { error: NO_ACCESS };

  const employed = new Set(
    (await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true } })).map((e) => e.id)
  );
  const rows = JobRole.flatMap((jobRole) =>
    formData.getAll(`role_${jobRole}`).map(String).filter((id) => employed.has(id)).map((employeeId) => ({ clientId, employeeId, jobRole }))
  );
  // Only managers may hand the client to a different leader.
  const wanted = String(formData.get("teamLeaderId") ?? "");
  const teamLeaderId = a.manager ? (employed.has(wanted) ? wanted : null) : a.client.teamLeaderId;

  const before = new Set(a.client.allocations.map((x) => x.employeeId).concat(a.client.teamLeaderId ?? []));
  await prisma.$transaction([
    prisma.clientAllocation.deleteMany({ where: { clientId } }),
    prisma.clientAllocation.createMany({ data: rows }),
    prisma.client.update({ where: { id: clientId }, data: { teamLeaderId, onboardedAt: a.client.onboardedAt ?? new Date() } }),
  ]);
  await syncClientChannel(clientId);
  const added = rows.map((r) => r.employeeId).concat(teamLeaderId ?? []).filter((id) => !before.has(id));
  await notify(added, { type: "CLIENT_ASSIGNED", title: `You're on the ${a.client.name} team`, link: `/clients/${clientId}` }, session.employeeId);
  await record(session, "CLIENT", `Changed the team of ${a.client.name}`);
  refresh(clientId);
  revalidatePath("/allocation");
  return { ok: true };
}

const CredentialSchema = z.object({
  platform: text(60).min(1, "Which platform?"),
  username: text(150).min(1, "Enter the username or email."),
  password: text(300).min(1, "Enter the password."),
  url: link,
});

export async function addCredential(clientId: string, _state: AgencyState, formData: FormData): Promise<AgencyState> {
  await requireModule("clients");
  const a = await access(clientId);
  if (!a?.canEditLogins) return { error: "Only the client's brand strategist or an admin can save logins." };
  const v = CredentialSchema.safeParse({
    platform: formData.get("platform"),
    username: formData.get("username"),
    password: formData.get("password"),
    url: formData.get("url") ?? "",
  });
  if (!v.success) return { error: first(v.error) };
  const { password, url, ...rest } = v.data;
  await prisma.clientCredential.create({ data: { clientId, ...rest, url: url || null, sealed: await sealSecret(password) } });
  await record(await verifySession(), "CLIENT", `Saved a ${rest.platform} login for ${a.client.name}`);
  refresh(clientId);
  return { ok: true };
}

/** Returns one password to someone on the client's team, and records that they asked for it. */
export async function revealCredential(credentialId: string) {
  const session = await requireModule("clients");
  const credential = await prisma.clientCredential.findUnique({ where: { id: credentialId } });
  const a = credential && (await clientAccess(session, credential.clientId));
  if (!credential || !a?.canUseLogins) return { error: "You don't have access to this login." };
  await prisma.credentialAccess.create({ data: { credentialId, employeeId: session.employeeId } });
  await record(session, "LOGIN_REVEALED", `Revealed the ${credential.platform} login of ${a!.client.name}`);
  return { password: openSecret(credential.sealed) };
}

export async function deleteCredential(clientId: string, credentialId: string) {
  await requireModule("clients");
  const a = await access(clientId);
  if (!a?.canEditLogins) return;
  await prisma.clientCredential.deleteMany({ where: { id: credentialId, clientId } });
  await record(await verifySession(), "DELETED", `Deleted a saved login of ${a.client.name}`);
  refresh(clientId);
}

const TargetSchema = z.object({
  name: text(100).min(1, "Name the deliverable."),
  kind: z.enum(DeliverableKind),
  monthly: z.coerce.number().int("Use whole numbers.").min(1, "Enter how many per month.").max(1000),
});

export async function addTarget(clientId: string, _state: AgencyState, formData: FormData): Promise<AgencyState> {
  await requireModule("deliverables");
  const a = await access(clientId);
  if (!a?.canSetUp) return { error: NO_ACCESS };
  const v = TargetSchema.safeParse(Object.fromEntries(["name", "kind", "monthly"].map((k) => [k, formData.get(k)])));
  if (!v.success) return { error: first(v.error) };
  await prisma.deliverableTarget.create({ data: { clientId, ...v.data } });
  refresh(clientId);
  return { ok: true };
}

export async function removeTarget(clientId: string, targetId: string) {
  await requireModule("deliverables");
  const a = await access(clientId);
  if (!a?.canSetUp) return;
  await prisma.deliverableTarget.deleteMany({ where: { id: targetId, clientId } });
  refresh(clientId);
}

export async function recordProgress(targetId: string, delta: 1 | -1) {
  await requireModule("deliverables");
  const target = await prisma.deliverableTarget.findUnique({ where: { id: targetId } });
  if (!target || target.kind !== "MANUAL" || (delta !== 1 && delta !== -1)) return;
  const a = await access(target.clientId);
  if (!a?.canWork) return;
  const month = dateOnly().toISOString().slice(0, 7);
  const existing = await prisma.deliverableEntry.findUnique({ where: { targetId_month: { targetId, month } } });
  const done = Math.max((existing?.done ?? 0) + delta, 0);
  await prisma.deliverableEntry.upsert({ where: { targetId_month: { targetId, month } }, update: { done }, create: { targetId, month, done } });
  refresh(target.clientId);
}
