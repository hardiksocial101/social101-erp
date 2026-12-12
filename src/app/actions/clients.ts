"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { record } from "@/lib/audit";
import { syncClientChannel } from "@/lib/client-chat";
import { isOnClient } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { canManageClients } from "@/lib/permissions";
import { ClientContactSchema, ClientFormSchema } from "@/lib/validations/client";

export type ClientActionState = { error?: string } | undefined;

async function requireClientManager() {
  const session = await verifySession();
  if (!canManageClients(session.role)) {
    throw new Error("Not authorized to manage clients.");
  }
  return session;
}

function parseClientForm(formData: FormData) {
  return ClientFormSchema.safeParse({
    name: formData.get("name"),
    industry: formData.get("industry") ?? "",
    website: formData.get("website") ?? "",
    status: formData.get("status"),
    accountManagerId: formData.get("accountManagerId") ?? "",
    startDate: formData.get("startDate"),
    notes: formData.get("notes") ?? "",
  });
}

function clientData(data: NonNullable<ReturnType<typeof parseClientForm>["data"]>) {
  return {
    name: data.name,
    industry: data.industry || null,
    website: data.website || null,
    status: data.status,
    accountManagerId: data.accountManagerId && data.accountManagerId !== "none" ? data.accountManagerId : null,
    startDate: new Date(data.startDate),
    notes: data.notes || null,
  };
}

export async function createClient(_state: ClientActionState, formData: FormData): Promise<ClientActionState> {
  await requireModule("clients");
  const session = await requireClientManager();

  const validated = parseClientForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  // Optional primary contact captured at creation time.
  const contactName = String(formData.get("contactName") ?? "").trim();
  let contact: { name: string; email: string | null; phone: string | null; role: string | null } | null = null;
  if (contactName) {
    const parsedContact = ClientContactSchema.safeParse({
      name: contactName,
      email: formData.get("contactEmail") ?? "",
      phone: formData.get("contactPhone") ?? "",
      role: "",
    });
    if (!parsedContact.success) return { error: parsedContact.error.issues[0]?.message ?? "Invalid contact." };
    contact = {
      name: parsedContact.data.name,
      email: parsedContact.data.email || null,
      phone: parsedContact.data.phone || null,
      role: null,
    };
  }

  const details = clientData(validated.data);
  // Whoever adds a client is on it, unless they hand it to someone else.
  if (session.role !== "ADMIN") details.accountManagerId ??= session.employeeId;
  const client = await prisma.client.create({
    data: {
      ...details,
      ...(contact ? { contacts: { create: { ...contact, isPrimary: true } } } : {}),
    },
  });

  await syncClientChannel(client.id);
  await record(session, "CLIENT", `Added the client ${client.name}`);
  revalidatePath("/clients");
  redirect((await isOnClient(session, client.id)) ? `/clients/${client.id}/onboarding` : "/clients");
}

export async function updateClient(
  clientId: string,
  _state: ClientActionState,
  formData: FormData
): Promise<ClientActionState> {
  await requireModule("clients");
  const session = await requireClientManager();
  if (!(await isOnClient(session, clientId))) return { error: "You aren't on this client's team." };

  const validated = parseClientForm(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  await prisma.client.update({ where: { id: clientId }, data: clientData(validated.data) });
  await syncClientChannel(clientId);

  await record(session, "CLIENT", `Edited the client ${validated.data.name}`);
  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  redirect((await isOnClient(session, clientId)) ? `/clients/${clientId}` : "/clients");
}

export async function addClientContact(
  clientId: string,
  _state: ClientActionState,
  formData: FormData
): Promise<ClientActionState> {
  await requireModule("clients");
  if (!(await isOnClient(await requireClientManager(), clientId))) return { error: "You aren't on this client's team." };

  const validated = ClientContactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    role: formData.get("role") ?? "",
  });
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const hasContacts = (await prisma.clientContact.count({ where: { clientId } })) > 0;
  await prisma.clientContact.create({
    data: {
      clientId,
      name: validated.data.name,
      email: validated.data.email || null,
      phone: validated.data.phone || null,
      role: validated.data.role || null,
      isPrimary: !hasContacts,
    },
  });

  revalidatePath(`/clients/${clientId}`);
}
