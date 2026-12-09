import "server-only";

import { canManageClients } from "@/lib/permissions";
import { strategistsFor } from "@/lib/post-tasks";
import type { SessionPayload } from "@/lib/session";

type DueTask = { createdById: string; assignees: { employeeId: string }[]; project: { ownerId: string; client: { id: string } } };

/** Who may propose a different date to the assignee: the people who look after the client's work. */
export async function canRequestDue(session: SessionPayload, task: DueTask) {
  if (task.assignees.some((a) => a.employeeId === session.employeeId)) return false;
  if (canManageClients(session.role) || task.project.ownerId === session.employeeId || task.createdById === session.employeeId) return true;
  return (await strategistsFor(task.project.client.id)).includes(session.employeeId);
}
