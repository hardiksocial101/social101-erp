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

/** Edit a post's content: managers, the client's account manager, its creator or its assignee. */
export function canEditPost(
  actor: Actor,
  post: { createdById: string; assigneeId: string | null; client: { accountManagerId: string | null; teamLeaderId: string | null } }
) {
  return canSignOffContent(actor, post.client) || post.createdById === actor.employeeId || post.assigneeId === actor.employeeId;
}

/** Review work, send it to a client and manage review links: managers, the team leader or the account manager. */
export function canSignOffContent(actor: Actor, client: { accountManagerId: string | null; teamLeaderId: string | null }) {
  return canManageClients(actor.role) || client.accountManagerId === actor.employeeId || client.teamLeaderId === actor.employeeId;
}
