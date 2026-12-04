"use server";

// Creative and web requests between team members, reviewed by the team leader.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requestScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { isWebAddress, RequestType } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { TaskPriority } from "@/lib/validations/task";

export type RequestState = { error?: string; ok?: boolean } | undefined;

const link = z.string().trim().max(1000).refine(isWebAddress, "Links must start with https://");
const first = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";

const RequestSchema = z.object({
  clientId: z.string().min(1, "Choose a client."),
  type: z.enum(RequestType),
  title: z.string().trim().min(1, "Give it a title.").max(150),
  brief: z.string().trim().max(5000),
  referenceUrl: link,
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date."),
  priority: z.enum(TaskPriority),
  assigneeId: z.string().min(1, "Choose who should do it."),
});

export async function createRequest(_state: RequestState, formData: FormData): Promise<RequestState> {
  const session = await requireModule("requests");
  const v = RequestSchema.safeParse({
    clientId: formData.get("clientId") ?? "",
    type: formData.get("type"),
    title: formData.get("title"),
    brief: formData.get("brief") ?? "",
    referenceUrl: formData.get("referenceUrl") ?? "",
    dueDate: formData.get("dueDate") ?? "",
    priority: formData.get("priority"),
    assigneeId: formData.get("assigneeId") ?? "",
  });
  if (!v.success) return { error: first(v.error) };
  const a = await clientAccess(session, v.data.clientId);
  if (!a?.canWork) return { error: "You aren't on this client's team." };
  if (!(await prisma.employee.findFirst({ where: { id: v.data.assigneeId, status: { not: "EXITED" } } }))) return { error: "That person isn't available." };

  const { dueDate, brief, referenceUrl, ...rest } = v.data;
  const request = await prisma.workRequest.create({
    data: { ...rest, brief: brief || null, referenceUrl: referenceUrl || null, dueDate: new Date(dueDate), requestedById: session.employeeId },
  });
  await notify([request.assigneeId], { type: "REQUEST", title: `New request: ${request.title}`, body: a.client.name, link: `/requests/${request.id}` }, session.employeeId);
  revalidatePath("/requests");
  redirect(`/requests/${request.id}`);
}

const STEPS = {
  start: { from: ["REQUESTED", "CHANGES"], to: "IN_PROGRESS", by: "assignee", log: "Started work" },
  submit: { from: ["REQUESTED", "IN_PROGRESS", "CHANGES"], to: "SUBMITTED", by: "assignee", log: "Submitted for review" },
  approve: { from: ["SUBMITTED"], to: "APPROVED", by: "reviewer", log: "Approved" },
  changes: { from: ["SUBMITTED", "APPROVED"], to: "CHANGES", by: "reviewer", log: "Asked for changes" },
} as const;

export async function moveRequest(requestId: string, _state: RequestState, formData: FormData): Promise<RequestState> {
  const session = await requireModule("requests");
  const key = String(formData.get("step"));
  if (!Object.hasOwn(STEPS, key)) return { error: "Unknown action." };
  const step = STEPS[key as keyof typeof STEPS];

  const request = await prisma.workRequest.findFirst({ where: { id: requestId, AND: [requestScope(session)] }, include: { client: true } });
  if (!request) return { error: "Request not found." };
  // Null for someone outside the client's team who was given, or raised, this one request.
  const a = await clientAccess(session, request.clientId);
  const allowed =
    step.by === "assignee"
      ? request.assigneeId === session.employeeId || a?.canReview
      : // Nobody signs off their own work unless they lead the client.
        a?.canReview || (request.requestedById === session.employeeId && request.assigneeId !== session.employeeId);
  if (!allowed) return { error: "You can't do that on this request." };

  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  const delivery = link.safeParse(formData.get("deliveryUrl") ?? "");
  if (!delivery.success) return { error: first(delivery.error) };
  if (key === "submit" && !delivery.data && !request.deliveryUrl) return { error: "Add a link to the finished work." };
  if (key === "changes" && !note) return { error: "Say what needs changing." };

  const moved = await prisma.workRequest.updateMany({
    where: { id: requestId, status: { in: [...step.from] } },
    data: { status: step.to, ...(delivery.data && { deliveryUrl: delivery.data }) },
  });
  if (moved.count === 0) return { error: "This request has moved on. Reload the page." };
  await prisma.workNote.create({ data: { requestId, authorId: session.employeeId, body: note ? `${step.log}: ${note}` : step.log } });

  const to = key === "submit" ? [request.client.teamLeaderId, request.requestedById] : [request.assigneeId, request.requestedById];
  await notify(to, { type: "REQUEST", title: `${step.log}: ${request.title}`, body: request.client.name, link: `/requests/${requestId}` }, session.employeeId);
  revalidatePath(`/requests/${requestId}`);
  revalidatePath("/requests");
  return { ok: true };
}

export async function addRequestNote(requestId: string, _state: RequestState, formData: FormData): Promise<RequestState> {
  const session = await requireModule("requests");
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!body) return { error: "Write something first." };
  const request = await prisma.workRequest.findFirst({ where: { id: requestId, AND: [requestScope(session)] } });
  const a = request && (await clientAccess(session, request.clientId));
  if (!request || !(a?.canWork || request.assigneeId === session.employeeId)) return { error: "You can't comment here." };
  await prisma.workNote.create({ data: { requestId, authorId: session.employeeId, body } });
  await notify([request.assigneeId, request.requestedById], { type: "REQUEST", title: `${session.name} commented on ${request.title}`, body, link: `/requests/${requestId}` }, session.employeeId);
  revalidatePath(`/requests/${requestId}`);
  return { ok: true };
}
