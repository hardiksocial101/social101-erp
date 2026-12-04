"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule } from "@/lib/access";
import { JobRole } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { field, readForm } from "@/lib/forms";
import { recentPeriods, STARTER_KPIS } from "@/lib/kpis";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

// A null client means Social101's own KPIs.
async function rights(clientId: string | null) {
  const session = await verifySession();
  if (!clientId) {
    const manager = canManageClients(session.role);
    return { define: manager, record: manager };
  }
  const access = await clientAccess(session, clientId);
  return { define: Boolean(access?.canSetUp), record: Boolean(access?.canWork) };
}

const refresh = (clientId: string | null) => {
  revalidatePath(clientId ? `/clients/${clientId}/kpis` : "/kpis");
  revalidatePath("/kpis");
};

const KpiSchema = {
  name: field.required(100, "Name the KPI."),
  unit: field.text(20),
  cadence: z.enum(["WEEKLY", "MONTHLY"]),
  target: z.coerce.number().min(0, "The target can't be negative.").max(1e12),
  direction: z.enum(["higher", "lower"]),
  jobRole: z.union([z.literal(""), z.enum(JobRole)]),
};

export async function addKpi(clientId: string | null, _s: State, formData: FormData): Promise<State> {
  await requireModule("kpis");
  if (!(await rights(clientId)).define) return { error: "You can't set KPIs here." };
  const v = readForm(KpiSchema, formData);
  if (!v.ok) return { error: v.error };
  const { direction, unit, jobRole, ...rest } = v.data;
  await prisma.kpi.create({ data: { ...rest, clientId, unit: unit || null, jobRole: jobRole || null, lowerIsBetter: direction === "lower" } });
  refresh(clientId);
  return { ok: true, message: "KPI added." };
}

export async function addStarterKpis(clientId: string) {
  await requireModule("kpis");
  if (!(await rights(clientId)).define) return;
  const client = await prisma.client.findUniqueOrThrow({ where: { id: clientId }, include: { services: true, kpis: true } });
  const have = new Set(client.kpis.map((k) => k.name));
  const services = client.services.length ? client.services.map((s) => s.service) : ["SOCIAL_MEDIA"];
  const data = services.flatMap((s) => STARTER_KPIS[s] ?? []).filter((k) => !have.has(k.name));
  if (data.length) await prisma.kpi.createMany({ data: data.map((k) => ({ ...k, clientId })) });
  refresh(clientId);
}

export async function setKpiTarget(clientId: string | null, kpiId: string, formData: FormData) {
  await requireModule("kpis");
  if (!(await rights(clientId)).define) return;
  const target = z.coerce.number().min(0).max(1e12).safeParse(formData.get("target"));
  if (!target.success) return;
  await prisma.kpi.updateMany({ where: { id: kpiId, clientId }, data: { target: target.data } });
  refresh(clientId);
}

export async function removeKpi(clientId: string | null, kpiId: string) {
  await requireModule("kpis");
  if (!(await rights(clientId)).define) return;
  await prisma.kpi.deleteMany({ where: { id: kpiId, clientId } });
  refresh(clientId);
}

export async function recordKpi(clientId: string | null, kpiId: string, formData: FormData) {
  await requireModule("kpis");
  if (!(await rights(clientId)).record) return;
  const kpi = await prisma.kpi.findFirst({ where: { id: kpiId, clientId } });
  const raw = String(formData.get("value") ?? "").trim();
  const value = Number(raw);
  if (!kpi || !raw || !Number.isFinite(value) || value < 0 || value > 1e12) return;
  // Only the running period and the one just closed can be filled in.
  const periodStart = recentPeriods(kpi.cadence, 2)[formData.get("period") === "last" ? 1 : 0];
  await prisma.kpiValue.upsert({ where: { kpiId_periodStart: { kpiId, periodStart } }, update: { value }, create: { kpiId, periodStart, value } });
  refresh(clientId);
}
