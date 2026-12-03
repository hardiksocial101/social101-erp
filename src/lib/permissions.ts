import type { Role } from "@/lib/session";

type Actor = { role: Role; employeeId: string };

/** Who can create/edit clients and see the full client list. */
export function canManageClients(role: Role) {
  return role === "ADMIN" || role === "HR" || role === "MANAGER";
}

/** Create/edit a project, manage its members. Owner can always manage their own project. */
export function canManageProject(actor: Actor, project: { ownerId: string }) {
  return canManageClients(actor.role) || project.ownerId === actor.employeeId;
}

/** Create tasks in a project: managers, the owner, or any project member. */
export function canCreateTask(actor: Actor, project: { ownerId: string; memberIds: string[] }) {
  return canManageProject(actor, project) || project.memberIds.includes(actor.employeeId);
}

/** Edit task details (title, priority, due date, assignees): managers, project owner or the task's creator. */
export function canEditTaskDetails(
  actor: Actor,
  task: { createdById: string; project: { ownerId: string } }
) {
  return canManageProject(actor, task.project) || task.createdById === actor.employeeId;
}

/** Change status / comment: anyone who can edit details, or an assignee. */
export function canUpdateTaskProgress(
  actor: Actor,
  task: { createdById: string; project: { ownerId: string }; assigneeIds: string[] }
) {
  return canEditTaskDetails(actor, task) || task.assigneeIds.includes(actor.employeeId);
}
