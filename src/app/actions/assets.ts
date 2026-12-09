"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { ASSET_CATEGORIES, CONDITIONS, MANUAL_STATUS, canManageAssets } from "@/lib/assets";
import { dateOnly, formatDate } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

export type AssetState = { error?: string; ok?: boolean } | undefined;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Pick a valid date." });
const optionalDay = z.union([z.literal(""), day]).optional();
const keys = <T extends object>(o: T) => Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]];

const AssetSchema = z.object({
  tag: z.string().trim().toUpperCase().min(2, { message: "Give the item a tag, like CAM-004." }).max(30).regex(/^[A-Z0-9][A-Z0-9._-]*$/, { message: "Use letters, numbers and dashes in the tag." }),
  name: z.string().trim().min(2, { message: "Name the item." }).max(120),
  category: z.enum(keys(ASSET_CATEGORIES)),
  serial: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  purchasedOn: optionalDay,
  condition: z.enum(keys(CONDITIONS)),
});

function refresh(assetId?: string) {
  revalidatePath("/assets");
  if (assetId) revalidatePath(`/assets/${assetId}`);
}

async function requireManager() {
  const session = await requireModule("assets");
  return canManageAssets(session.role) ? session : null;
}

/** Everyone who looks after the equipment list. */
async function managerIds() {
  const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: { in: ["ADMIN", "HR"] } } }, select: { id: true } });
  return people.map((p) => p.id);
}

export async function createAsset(_state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireManager();
  if (!session) return { error: "Only HR and admins add equipment." };
  const input = AssetSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  if (await prisma.asset.findUnique({ where: { tag: input.data.tag }, select: { id: true } })) return { error: `The tag ${input.data.tag} is already used.` };
  await prisma.asset.create({
    data: { ...input.data, serial: input.data.serial || null, notes: input.data.notes || null, purchasedOn: input.data.purchasedOn ? new Date(input.data.purchasedOn) : null },
  });
  refresh();
  return { ok: true };
}

export async function updateAsset(assetId: string, _state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireManager();
  if (!session) return { error: "Only HR and admins edit equipment." };
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, include: { allocations: { where: { returnedAt: null }, select: { id: true } } } });
  if (!asset) return { error: "Item not found." };
  const input = AssetSchema.omit({ tag: true }).extend({ status: z.string() }).safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };

  const held = asset.allocations.length > 0;
  let status = asset.status;
  if (!held && (MANUAL_STATUS as readonly string[]).includes(input.data.status)) status = input.data.status;
  else if (held && input.data.status !== "ALLOCATED") return { error: "Record its return before changing the status." };

  await prisma.asset.update({
    where: { id: assetId },
    data: { name: input.data.name, category: input.data.category, serial: input.data.serial || null, notes: input.data.notes || null, purchasedOn: input.data.purchasedOn ? new Date(input.data.purchasedOn) : null, condition: input.data.condition, status },
  });
  refresh(assetId);
  return { ok: true };
}

/** Gives the item to a person and closes any request they had for it. */
async function handOut(session: SessionPayload, assetId: string, employeeId: string, details: { purpose: string | null; dueBackOn: Date | null; conditionOut: string }) {
  const asset = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!asset) return "Item not found.";
  if (asset.status !== "AVAILABLE") return "That item isn't available to hand out.";
  const person = await prisma.employee.findFirst({ where: { id: employeeId, status: { not: "EXITED" } }, select: { id: true } });
  if (!person) return "Pick who is taking it.";

  await prisma.$transaction([
    prisma.assetAllocation.create({ data: { assetId, employeeId, allocatedById: session.employeeId, ...details } }),
    prisma.asset.update({ where: { id: assetId }, data: { status: "ALLOCATED", condition: details.conditionOut } }),
    prisma.assetRequest.updateMany({ where: { assetId, requestedById: employeeId, status: "PENDING" }, data: { status: "FULFILLED", decidedById: session.employeeId, decidedAt: new Date() } }),
  ]);
  await notify([employeeId], { type: "ASSET_GIVEN", title: `${asset.name} (${asset.tag}) was given to you`, body: details.dueBackOn ? `Please return it by ${formatDate(details.dueBackOn)}` : details.purpose ?? undefined, link: `/assets/${assetId}` }, session.employeeId);
  return null;
}

const AllocateSchema = z.object({
  employeeId: z.string().min(1, { message: "Pick who is taking it." }),
  purpose: z.string().trim().max(200).optional(),
  dueBackOn: optionalDay,
  conditionOut: z.enum(keys(CONDITIONS)),
});

export async function allocateAsset(assetId: string, _state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireManager();
  if (!session) return { error: "Only HR and admins hand equipment out." };
  const input = AllocateSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const error = await handOut(session, assetId, input.data.employeeId, {
    purpose: input.data.purpose || null,
    dueBackOn: input.data.dueBackOn ? new Date(input.data.dueBackOn) : null,
    conditionOut: input.data.conditionOut,
  });
  if (error) return { error };
  refresh(assetId);
  return { ok: true };
}

const ReturnSchema = z.object({ conditionIn: z.enum(keys(CONDITIONS)), returnNote: z.string().trim().max(300).optional() });

/** HR records that the item is back, and what state it came back in. */
export async function returnAsset(allocationId: string, _state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireManager();
  if (!session) return { error: "Only HR and admins record returns." };
  const input = ReturnSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const allocation = await prisma.assetAllocation.findFirst({ where: { id: allocationId, returnedAt: null }, include: { asset: true } });
  if (!allocation) return { error: "That item has already been returned." };

  const damaged = input.data.conditionIn === "DAMAGED";
  await prisma.$transaction([
    prisma.assetAllocation.update({ where: { id: allocationId }, data: { returnedAt: new Date(), receivedById: session.employeeId, conditionIn: input.data.conditionIn, returnNote: input.data.returnNote || null } }),
    prisma.asset.update({ where: { id: allocation.assetId }, data: { status: damaged ? "REPAIR" : "AVAILABLE", condition: input.data.conditionIn } }),
  ]);
  await notify([allocation.employeeId], { type: "ASSET_RETURNED", title: `Return recorded: ${allocation.asset.name} (${allocation.asset.tag})`, body: `Received in ${CONDITIONS[input.data.conditionIn].toLowerCase()} condition`, link: `/assets/${allocation.assetId}` }, session.employeeId);
  if (!damaged) {
    const waiting = await prisma.assetRequest.findMany({ where: { assetId: allocation.assetId, status: "PENDING" }, select: { requestedById: true } });
    await notify(waiting.map((w) => w.requestedById), { type: "ASSET_AVAILABLE", title: `${allocation.asset.name} is available now`, body: "It was returned. Your request is waiting for HR.", link: `/assets/${allocation.assetId}` });
  }
  refresh(allocation.assetId);
  return { ok: true };
}

const RequestSchema = z.object({ neededFrom: day, neededUntil: optionalDay, purpose: z.string().trim().min(3, { message: "Say what you need it for." }).max(300) });

export async function requestAsset(assetId: string, _state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireModule("assets");
  const input = RequestSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, include: { allocations: { where: { returnedAt: null }, include: { employee: { select: { id: true, firstName: true, lastName: true } } } } } });
  if (!asset || ["LOST", "RETIRED"].includes(asset.status)) return { error: "That item can't be requested." };
  const holder = asset.allocations[0];
  if (holder?.employeeId === session.employeeId) return { error: "You already have this." };
  const from = new Date(input.data.neededFrom);
  const until = input.data.neededUntil ? new Date(input.data.neededUntil) : null;
  if (from < dateOnly()) return { error: "Choose today or a later day." };
  if (until && until < from) return { error: "The end date is before the start." };
  if (await prisma.assetRequest.count({ where: { assetId, requestedById: session.employeeId, status: "PENDING" } })) return { error: "You already have a request waiting for this item." };

  await prisma.assetRequest.create({ data: { assetId, requestedById: session.employeeId, neededFrom: from, neededUntil: until, purpose: input.data.purpose } });
  const note = holder ? `It is with ${holder.employee.firstName} ${holder.employee.lastName}.` : "It is available.";
  await notify(await managerIds(), { type: "ASSET_REQUEST", title: `${session.name} asks for ${asset.name} (${asset.tag})`, body: `${input.data.purpose}. ${note}`, link: `/assets/${assetId}` }, session.employeeId);
  if (holder) await notify([holder.employeeId], { type: "ASSET_WANTED", title: `${session.name} would like ${asset.name}, which you have`, body: holder.dueBackOn ? `You noted it back by ${formatDate(holder.dueBackOn)}.` : "Please return it when you are done.", link: `/assets/${assetId}` }, session.employeeId);
  refresh(assetId);
  return { ok: true };
}

/** HR answers a request: handing the item over now if it is free, or declining with a reason. */
export async function decideAssetRequest(requestId: string, accept: boolean, _state: AssetState, formData: FormData): Promise<AssetState> {
  const session = await requireManager();
  if (!session) return { error: "Only HR and admins answer requests." };
  const request = await prisma.assetRequest.findFirst({ where: { id: requestId, status: "PENDING" }, include: { asset: true } });
  if (!request) return { error: "That request has already been answered." };

  if (accept) {
    const error = await handOut(session, request.assetId, request.requestedById, { purpose: request.purpose, dueBackOn: request.neededUntil, conditionOut: request.asset.condition });
    if (error) return { error: error === "That item isn't available to hand out." ? "It isn't back yet. Record its return first, or decline." : error };
  } else {
    const note = String(formData.get("note") ?? "").trim().slice(0, 300);
    if (!note) return { error: "Say why you are declining." };
    await prisma.assetRequest.update({ where: { id: requestId }, data: { status: "DECLINED", decidedById: session.employeeId, decidedAt: new Date(), decisionNote: note } });
    await notify([request.requestedById], { type: "ASSET_DECLINED", title: `Your request for ${request.asset.name} was declined`, body: note, link: `/assets/${request.assetId}` }, session.employeeId);
  }
  refresh(request.assetId);
  return { ok: true };
}

export async function cancelAssetRequest(requestId: string) {
  const session = await requireModule("assets");
  const result = await prisma.assetRequest.updateMany({ where: { id: requestId, requestedById: session.employeeId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (result.count) refresh();
}
