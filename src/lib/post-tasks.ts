import "server-only";

import { dateOnly, formatDate } from "@/lib/date";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { leastLoaded } from "@/lib/workload";

/** A planner post lands on its creative's task list this many days before it goes out. */
export const LEAD_DAYS = 10;
/** The creative is due this many days before the post date, leaving time for review and client approval. */
export const DUE_BUFFER_DAYS = 2;

const DAY = 86_400_000;
const VIDEO = new Set(["REEL", "VIDEO"]);
const HOURS: Record<string, number> = { POST: 2, CAROUSEL: 3, REEL: 4, STORY: 1, VIDEO: 6 };
const FINISHED = ["PUBLISHED", "REJECTED"];

export const projectName = "Social media content";

const roleFor = (format: string) => (VIDEO.has(format) ? "VIDEO_EDITOR" : "GRAPHIC_DESIGNER");

/** When the creative is due: a couple of days ahead of the post, and never in the past. */
export function dueFor(scheduledFor: Date) {
  const due = new Date(scheduledFor.getTime() - DUE_BUFFER_DAYS * DAY);
  const today = dateOnly();
  return due < today ? today : due;
}

type Post = NonNullable<Awaited<ReturnType<typeof loadPosts>>>[number];

function loadPosts(where: object) {
  return prisma.socialPost.findMany({
    where,
    include: { client: { select: { id: true, name: true, teamLeaderId: true, accountManagerId: true, allocations: { select: { employeeId: true, jobRole: true } } } }, task: { include: { assignees: true, dueChanges: { select: { id: true } } } } },
    take: 100,
  });
}

/** The client's strategists and leads: the people who hear about a due date moving. */
export async function strategistsFor(clientId: string) {
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { teamLeaderId: true, accountManagerId: true, allocations: { where: { jobRole: "BRAND_STRATEGIST" }, select: { employeeId: true } } } });
  if (!client) return [];
  return [...new Set([client.teamLeaderId, client.accountManagerId, ...client.allocations.map((a) => a.employeeId)].filter((id): id is string => Boolean(id)))];
}

async function projectFor(post: Post) {
  const existing = await prisma.project.findFirst({ where: { clientId: post.clientId, name: projectName, status: { not: "COMPLETED" } } });
  if (existing) return existing;
  return prisma.project.create({
    data: { clientId: post.clientId, name: projectName, description: "Creative work for planned posts, made automatically from the content planner.", status: "ACTIVE", ownerId: post.client.teamLeaderId ?? post.client.accountManagerId ?? post.createdById },
  });
}

async function pickAssignee(post: Post) {
  if (post.assigneeId) return post.assigneeId;
  const role = roleFor(post.format);
  const candidates = post.client.allocations.filter((a) => a.jobRole === role).map((a) => a.employeeId);
  const active = candidates.length ? (await prisma.employee.findMany({ where: { id: { in: candidates }, status: { not: "EXITED" } }, select: { id: true } })).map((e) => e.id) : [];
  return leastLoaded(active);
}

async function assign(taskId: string, projectId: string, employeeId: string) {
  await prisma.projectMember.upsert({ where: { projectId_employeeId: { projectId, employeeId } }, update: {}, create: { projectId, employeeId } });
  await prisma.taskAssignee.deleteMany({ where: { taskId } });
  await prisma.taskAssignee.create({ data: { taskId, employeeId } });
}

async function syncOne(post: Post) {
  const task = post.task;

  if (task) {
    if (task.status === "DONE") return;
    // The post got approved, published or rejected, so the creative is finished.
    if (["APPROVED", "PUBLISHED", "REJECTED"].includes(post.status)) {
      await prisma.task.update({ where: { id: task.id }, data: { status: "DONE", completedAt: new Date() } });
      return;
    }
    const due = dueFor(post.scheduledFor);
    // A date someone changed on purpose is theirs to keep; otherwise it follows the post.
    if (!task.dueChanges.length && task.dueDate?.getTime() !== due.getTime()) await prisma.task.update({ where: { id: task.id }, data: { dueDate: due } });
    const current = task.assignees[0]?.employeeId ?? null;
    const wanted = post.assigneeId ?? current ?? (await pickAssignee(post));
    if (wanted && wanted !== current) {
      await assign(task.id, task.projectId, wanted);
      await notify([wanted], { type: "TASK_ASSIGNED", title: "You were assigned a task", body: task.title, link: `/tasks/${task.id}` }, post.createdById);
    }
    return;
  }

  if (FINISHED.includes(post.status) || post.status === "APPROVED") return;
  const project = await projectFor(post);
  const assigneeId = await pickAssignee(post);
  const video = VIDEO.has(post.format);
  const title = `${video ? "Edit" : "Design"}: ${post.title}`;
  let created;
  try {
    created = await prisma.task.create({
      data: {
        projectId: project.id,
        title,
        description: `${post.client.name} · ${post.format.toLowerCase()} going out on ${formatDate(post.scheduledFor)}. Made automatically from the content planner; the post is linked below.`,
        priority: "MEDIUM",
        dueDate: dueFor(post.scheduledFor),
        nature: video ? "VIDEO" : "DESIGN",
        jobRole: roleFor(post.format),
        estimateHours: HOURS[post.format] ?? 2,
        createdById: post.createdById,
        socialPostId: post.id,
      },
    });
  } catch {
    return; // another open tab made it first
  }
  if (assigneeId) {
    await assign(created.id, project.id, assigneeId);
    await notify([assigneeId], { type: "TASK_ASSIGNED", title: "You were assigned a task", body: `${title} · due ${created.dueDate?.toISOString().slice(0, 10)}`, link: `/tasks/${created.id}` }, post.createdById);
  } else {
    const leads = [post.client.teamLeaderId, post.client.accountManagerId, post.createdById].filter((id): id is string => Boolean(id));
    await notify(leads, { type: "TASK_UNASSIGNED", title: `No ${video ? "video editor" : "designer"} is allocated to ${post.client.name}`, body: `${title} has nobody to do it. Allocate someone, or assign it.`, link: `/tasks/${created.id}` });
  }
}

/** Puts planner posts on their creative's task list ahead of time, and keeps those tasks in step with the post. */
export async function syncPostTasks(postId?: string) {
  const today = dateOnly();
  const posts = await loadPosts(
    postId ? { id: postId } : { scheduledFor: { gte: today, lte: new Date(today.getTime() + LEAD_DAYS * DAY) }, status: { notIn: FINISHED } }
  );
  for (const post of posts) {
    // A single post is only given a task once it is inside the lead window; it is picked up later otherwise.
    if (!post.task && post.scheduledFor.getTime() > today.getTime() + LEAD_DAYS * DAY) continue;
    await syncOne(post);
  }
}

let lastSweep = 0;
/** The regular sweep, run from the open app at most every ten minutes. */
export async function sweepPostTasks() {
  if (Date.now() - lastSweep < 10 * 60_000) return;
  lastSweep = Date.now();
  await syncPostTasks();
  // Tasks of posts that were approved or published since last time are closed too.
  const open = await prisma.task.findMany({ where: { socialPostId: { not: null }, status: { not: "DONE" }, socialPost: { status: { in: ["APPROVED", "PUBLISHED", "REJECTED"] } } }, select: { socialPostId: true }, take: 100 });
  for (const t of open) if (t.socialPostId) await syncPostTasks(t.socialPostId);
}
