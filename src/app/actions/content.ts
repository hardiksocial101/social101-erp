"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { record } from "@/lib/audit";
import { clientScope, postScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { EDITABLE_STATUSES, MAX_IMAGE_BYTES, MAX_IMAGES_PER_POST, type PostStatus } from "@/lib/content";
import { verifySession } from "@/lib/dal";
import { sniffImageType } from "@/lib/images";
import { contentSignOffIds, notify } from "@/lib/notify";
import { canEditPost, canSignOffContent } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";
import { syncPostTasks } from "@/lib/post-tasks";
import { newReviewToken, reviewLinkExpiry } from "@/lib/review-link";
import { ApprovalRulesSchema, NoteSchema, PostFormSchema, PublishedUrlSchema } from "@/lib/validations/content";

export type ContentActionState = { error?: string; ok?: boolean } | undefined;

const STALE = "This post changed while you were looking at it. Reload the page and try again.";

function parsePost(formData: FormData) {
  return PostFormSchema.safeParse({
    title: formData.get("title"),
    caption: formData.get("caption") ?? "",
    platforms: formData.getAll("platforms"),
    format: formData.get("format"),
    scheduledFor: formData.get("scheduledFor"),
    scheduledTime: formData.get("scheduledTime") ?? "",
    assetUrl: formData.get("assetUrl") ?? "",
    assigneeId: formData.get("assigneeId") ?? "",
  });
}

async function validAssignee(id: string) {
  if (!id || id === "none") return null;
  const employee = await prisma.employee.findFirst({ where: { id, status: { not: "EXITED" } }, select: { id: true } });
  return employee?.id ?? null;
}

async function loadPost(session: SessionPayload, postId: string) {
  return prisma.socialPost.findFirst({ where: { id: postId, AND: [postScope(session)] }, include: { client: true } });
}

function refresh(postId: string) {
  revalidatePath(`/content/${postId}`);
  revalidatePath("/content");
  revalidatePath("/dashboard");
}

export async function createPost(_state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await requireModule("content");
  const validated = parsePost(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const client = await prisma.client.findFirst({ where: { id: String(formData.get("clientId") ?? ""), AND: [clientScope(session)] } });
  if (!client) return { error: "Pick a client." };

  const { platforms, scheduledFor, scheduledTime, assetUrl, assigneeId, ...rest } = validated.data;
  const post = await prisma.socialPost.create({
    data: {
      ...rest,
      clientId: client.id,
      platforms: platforms.join(","),
      scheduledFor: new Date(scheduledFor),
      scheduledTime: scheduledTime || null,
      assetUrl: assetUrl || null,
      assigneeId: await validAssignee(assigneeId),
      createdById: session.employeeId,
    },
  });
  await syncPostTasks(post.id);
  await notify([post.assigneeId], { type: "CONTENT_ASSIGNED", title: `You were assigned a post: ${post.title}`, body: client.name, link: `/content/${post.id}` }, session.employeeId);

  revalidatePath("/content");
  redirect(`/content/${post.id}`);
}

export async function updatePost(postId: string, _state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await requireModule("content");
  const post = await loadPost(session, postId);
  if (!post) return { error: "Post not found." };
  if (!canEditPost(session, post)) return { error: "You can't edit this post." };

  const validated = parsePost(formData);
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };

  const { platforms, scheduledFor, scheduledTime, assetUrl, assigneeId, ...rest } = validated.data;
  const result = await prisma.socialPost.updateMany({
    where: { id: postId, status: { in: EDITABLE_STATUSES } },
    data: {
      ...rest,
      platforms: platforms.join(","),
      scheduledFor: new Date(scheduledFor),
      scheduledTime: scheduledTime || null,
      assetUrl: assetUrl || null,
      assigneeId: await validAssignee(assigneeId),
    },
  });
  if (result.count === 0) return { error: "This post is locked. Pull it back to draft before editing." };
  await syncPostTasks(postId);

  refresh(postId);
  return { ok: true };
}

export async function addImage(postId: string, _state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await requireModule("content");
  const post = await loadPost(session, postId);
  if (!post) return { error: "Post not found." };
  if (!canEditPost(session, post)) return { error: "You can't edit this post." };

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image first." };
  if (file.size > MAX_IMAGE_BYTES) return { error: "Images must be 4 MB or smaller. Use the link field for videos." };

  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(data);
  if (!mimeType) return { error: "Upload a PNG, JPG, GIF or WebP image." };

  const error = await prisma.$transaction(async (tx) => {
    // Touching the post first makes sure it is still editable, and marks it as changed.
    const touched = await tx.socialPost.updateMany({
      where: { id: postId, status: { in: EDITABLE_STATUSES } },
      data: { updatedAt: new Date() },
    });
    if (touched.count === 0) return "This post is locked. Pull it back to draft before editing.";
    if ((await tx.postMedia.count({ where: { postId } })) >= MAX_IMAGES_PER_POST) {
      return `A post can hold up to ${MAX_IMAGES_PER_POST} images.`;
    }
    await tx.postMedia.create({
      data: { postId, fileName: file.name.slice(0, 150), mimeType, size: data.byteLength, data },
    });
    return null;
  });
  if (error) return { error };

  refresh(postId);
  return { ok: true };
}

export async function removeImage(postId: string, mediaId: string) {
  const session = await requireModule("content");
  const post = await loadPost(session, postId);
  if (!post || !canEditPost(session, post)) return { error: "You can't edit this post." };

  await prisma.$transaction(async (tx) => {
    const touched = await tx.socialPost.updateMany({
      where: { id: postId, status: { in: EDITABLE_STATUSES } },
      data: { updatedAt: new Date() },
    });
    if (touched.count) await tx.postMedia.deleteMany({ where: { id: mediaId, postId } });
  });
  refresh(postId);
}

export type PostStep = "submit" | "send" | "return" | "recall" | "reopen" | "publish" | "reject" | "rework";

const STEPS: Record<PostStep, { from: PostStatus[]; to: PostStatus; needs: "edit" | "signoff"; log: string }> = {
  submit: { from: ["DRAFT", "CHANGES_REQUESTED"], to: "INTERNAL_REVIEW", needs: "edit", log: "Submitted for internal review" },
  send: { from: ["INTERNAL_REVIEW"], to: "CLIENT_REVIEW", needs: "signoff", log: "Sent to the client" },
  return: { from: ["INTERNAL_REVIEW"], to: "DRAFT", needs: "signoff", log: "Returned to draft" },
  recall: { from: ["CLIENT_REVIEW"], to: "DRAFT", needs: "signoff", log: "Pulled back from the client" },
  reopen: { from: ["APPROVED"], to: "DRAFT", needs: "signoff", log: "Reopened; it needs approval again" },
  publish: { from: ["APPROVED"], to: "PUBLISHED", needs: "edit", log: "Marked as published" },
  reject: { from: ["DRAFT", "INTERNAL_REVIEW", "CLIENT_REVIEW", "CHANGES_REQUESTED", "APPROVED"], to: "REJECTED", needs: "signoff", log: "Rejected" },
  rework: { from: ["REJECTED"], to: "DRAFT", needs: "edit", log: "Taken back to draft to rework" },
};

/** `seenAt` is the post's last change when the page was loaded, so nobody sends a version they haven't seen. */
export async function movePost(
  postId: string,
  seenAt: number,
  _state: ContentActionState,
  formData: FormData
): Promise<ContentActionState> {
  const session = await requireModule("content");
  const step = String(formData.get("step")) as PostStep;
  const rule = Object.hasOwn(STEPS, step) ? STEPS[step] : null;
  if (!rule) return { error: "Unknown action." };

  const post = await prisma.socialPost.findFirst({
    where: { id: postId, AND: [postScope(session)] },
    include: { client: true, _count: { select: { media: true } } },
  });
  if (!post) return { error: "Post not found." };
  const allowed = rule.needs === "signoff" ? canSignOffContent(session, post.client) : canEditPost(session, post);
  if (!allowed) return { error: "You don't have permission to do that." };
  if (!rule.from.includes(post.status as PostStatus) || post.updatedAt.getTime() !== seenAt) return { error: STALE };

  const note = NoteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { error: note.error.issues[0]?.message };
  const publishedUrl = PublishedUrlSchema.safeParse(formData.get("publishedUrl") ?? "");
  if (!publishedUrl.success) return { error: publishedUrl.error.issues[0]?.message };

  if (step === "reject" && !note.data) return { error: "Say why you're rejecting it, in the note." };
  if (step === "send" && !post.caption.trim() && !post.assetUrl && post._count.media === 0) {
    return { error: "Add a caption, image or link before sending this to the client." };
  }

  const now = new Date();
  const moved = await prisma.$transaction(async (tx) => {
    const result = await tx.socialPost.updateMany({
      where: { id: postId, status: post.status, updatedAt: post.updatedAt },
      data: {
        status: rule.to,
        ...(step === "send" && {
          version: { increment: 1 },
          reviewDueAt: new Date(now.getTime() + post.client.reviewWindowHours * 60 * 60 * 1000),
        }),
        ...((rule.to === "DRAFT" || rule.to === "REJECTED") && { reviewDueAt: null, approvedAt: null, approvedByName: null }),
        ...(step === "publish" && { publishedAt: now, publishedUrl: publishedUrl.data || null }),
      },
    });
    if (result.count === 0) return false;
    await tx.postActivity.create({
      data: { postId, kind: "STATUS", authorId: session.employeeId, body: note.data ? `${rule.log}: ${note.data}` : rule.log },
    });
    return true;
  });
  if (!moved) return { error: STALE };
  if (step === "publish" || step === "reject") await syncPostTasks(postId);

  const link = `/content/${postId}`;
  if (step === "submit") {
    await notify(await contentSignOffIds(post.client), { type: "CONTENT_REVIEW", title: `Ready for review: ${post.title}`, body: post.client.name, link }, session.employeeId);
  } else if (step === "return" || step === "recall" || step === "reopen" || step === "reject") {
    await notify([post.createdById, post.assigneeId], { type: "CONTENT_RETURNED", title: `${rule.log}: ${post.title}`, body: note.data || post.client.name, link }, session.employeeId);
  }

  refresh(postId);
  return { ok: true };
}

export async function addPostComment(postId: string, _state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await requireModule("content");
  const post = await loadPost(session, postId);
  if (!post) return { error: "Post not found." };

  const body = NoteSchema.safeParse(formData.get("body") ?? "");
  if (!body.success) return { error: body.error.issues[0]?.message };
  if (!body.data) return { error: "Write something first." };

  const showClient = formData.get("showClient") === "on";
  if (showClient && !canEditPost(session, post)) return { error: "Only the people on this post can message the client." };

  await prisma.postActivity.create({
    data: { postId, kind: "COMMENT", body: body.data, internal: !showClient, authorId: session.employeeId },
  });
  refresh(postId);
  return { ok: true };
}

export async function deletePost(postId: string) {
  const session = await requireModule("content");
  const post = await loadPost(session, postId);
  if (!post) return { error: "Post not found." };
  if (!canSignOffContent(session, post.client) && post.createdById !== session.employeeId) {
    return { error: "You can't delete this post." };
  }
  // Anything a client has seen stays on record.
  const linked = await prisma.task.findUnique({ where: { socialPostId: postId }, select: { id: true } });
  const result = await prisma.socialPost.deleteMany({ where: { id: postId, status: "DRAFT", version: 0 } });
  if (result.count === 0) return { error: "Only drafts the client has never seen can be deleted." };
  // Its creative task goes with it.
  if (linked) await prisma.task.deleteMany({ where: { id: linked.id } });
  revalidatePath("/content");
  redirect("/content");
}

async function signOffClient(clientId: string) {
  const session = await verifySession();
  const client = await prisma.client.findFirst({ where: { id: clientId, AND: [clientScope(session)] } });
  return client && canSignOffContent(session, client) ? { session, client } : null;
}

export async function createReviewLink(clientId: string, _state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  await requireModule("content");
  const allowed = await signOffClient(clientId);
  if (!allowed) return { error: "You can't manage links for this client." };

  const label = String(formData.get("label") ?? "").trim().slice(0, 80) || "Client review link";
  await prisma.reviewLink.create({
    data: { clientId, label, token: newReviewToken(), createdById: allowed.session.employeeId, expiresAt: reviewLinkExpiry() },
  });
  await record(allowed.session, "CLIENT", `Made a review link for ${allowed.client.name}`);
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export async function revokeReviewLink(clientId: string, linkId: string) {
  await requireModule("content");
  if (!(await signOffClient(clientId))) return { error: "You can't manage links for this client." };
  await prisma.reviewLink.updateMany({ where: { id: linkId, clientId, revokedAt: null }, data: { revokedAt: new Date() } });
  await record(await verifySession(), "CLIENT", "Switched off a review link");
  revalidatePath(`/clients/${clientId}`);
}

/** Gives a link another ninety days, including one that has run out. */
export async function extendReviewLink(clientId: string, linkId: string) {
  await requireModule("content");
  const allowed = await signOffClient(clientId);
  if (!allowed) return;
  const done = await prisma.reviewLink.updateMany({ where: { id: linkId, clientId, revokedAt: null }, data: { expiresAt: reviewLinkExpiry() } });
  if (done.count) await record(allowed.session, "CLIENT", `Extended a review link for ${allowed.client.name}`);
  revalidatePath(`/clients/${clientId}`);
}

export async function updateApprovalRules(clientId: string, _state: ContentActionState, formData: FormData): Promise<ContentActionState> {
  await requireModule("content");
  if (!(await signOffClient(clientId))) return { error: "You can't change the rules for this client." };
  const validated = ApprovalRulesSchema.safeParse({
    maxRevisionRounds: formData.get("maxRevisionRounds"),
    reviewWindowHours: formData.get("reviewWindowHours"),
  });
  if (!validated.success) return { error: validated.error.issues[0]?.message ?? "Invalid input." };
  await prisma.client.update({ where: { id: clientId }, data: validated.data });
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}
