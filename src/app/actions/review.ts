"use server";

// Actions available to a client through a private review link, without an account.
// Everything here must be authorised by the token alone.
import { revalidatePath } from "next/cache";
import { record } from "@/lib/audit";
import { CLIENT_VISIBLE_STATUSES } from "@/lib/content";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { contentSignOffIds, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { activeReviewLink } from "@/lib/review-link";
import { ClientNameSchema, NoteSchema } from "@/lib/validations/content";

export type ReviewActionState = { error?: string; ok?: boolean } | undefined;

const CHANGED = "This post has been updated since you opened the page. Reload to see the latest version.";

export async function respondToPost(
  token: string,
  postId: string,
  version: number,
  _state: ReviewActionState,
  formData: FormData
): Promise<ReviewActionState> {
  const ip = (await clientIp()).slice(0, 45);
  if (!(await allowAttempt([{ key: `review:${ip}`, limit: 120 }]))) {
    return { error: "Too many actions in a short time. Please try again in a few minutes." };
  }

  const link = await activeReviewLink(token);
  if (!link) return { error: "This review link is no longer active." };

  const decision = String(formData.get("decision"));
  if (!["approve", "changes", "reject", "comment"].includes(decision)) return { error: "Unknown action." };

  const name = ClientNameSchema.safeParse(formData.get("name") ?? "");
  if (!name.success) return { error: name.error.issues[0]?.message };
  const note = NoteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { error: note.error.issues[0]?.message };
  if (decision !== "approve" && !note.data) {
    return { error: decision === "changes" ? "Tell us what you'd like changed." : decision === "reject" ? "Tell us why you're rejecting it." : "Write your comment first." };
  }

  const post = await prisma.socialPost.findFirst({
    where: { id: postId, clientId: link.clientId, status: { in: CLIENT_VISIBLE_STATUSES } },
  });
  if (!post) return { error: CHANGED };

  const entry = { postId, internal: false, clientName: name.data };

  if (decision === "comment") {
    await prisma.postActivity.create({ data: { ...entry, kind: "COMMENT", body: note.data } });
  } else {
    const limit = link.client.maxRevisionRounds;
    if (decision === "changes" && post.revisionsUsed >= limit) {
      return { error: "All revision rounds for this post have been used. Please contact your account manager." };
    }
    const done = await prisma.$transaction(async (tx) => {
      const result = await tx.socialPost.updateMany({
        where: {
          id: postId,
          status: "CLIENT_REVIEW",
          version,
          ...(decision === "changes" && { revisionsUsed: { lt: limit } }),
        },
        data:
          decision === "approve"
            ? { status: "APPROVED", approvedAt: new Date(), approvedByName: name.data, reviewDueAt: null }
            : decision === "reject"
              ? // Turning a post down outright is always open to the client and doesn't use a revision round.
                { status: "REJECTED", reviewDueAt: null }
              : { status: "CHANGES_REQUESTED", revisionsUsed: { increment: 1 }, reviewDueAt: null },
      });
      if (result.count === 0) return false;
      await tx.postActivity.create({
        data: {
          ...entry,
          kind: decision === "approve" ? "APPROVED" : decision === "reject" ? "REJECTED" : "CHANGES",
          body: note.data || "Approved",
        },
      });
      return true;
    });
    if (!done) return { error: CHANGED };
  }

  await record({ name: `${name.data} (client, ${link.client.name})` }, "CLIENT_SAID", `${decision === "comment" ? "Commented on" : decision === "approve" ? "Approved" : decision === "reject" ? "Rejected" : "Asked for changes to"} “${post.title}”`);
  const what = { approve: "approved", changes: "asked for changes on", reject: "rejected", comment: "commented on" }[decision as "approve" | "changes" | "reject" | "comment"];
  await notify([post.createdById, post.assigneeId, ...(await contentSignOffIds(link.client))], {
    type: "CLIENT_RESPONSE",
    title: `${link.client.name} ${what} ${post.title}`,
    body: note.data || name.data,
    link: `/content/${postId}`,
  });

  revalidatePath(`/review/${token}`);
  revalidatePath(`/content/${postId}`);
  revalidatePath("/content");
  return { ok: true };
}

/** The client's response to a weekly or monthly report. */
export async function giveReportFeedback(
  token: string,
  reportId: string,
  _state: ReviewActionState,
  formData: FormData
): Promise<ReviewActionState> {
  const ip = (await clientIp()).slice(0, 45);
  if (!(await allowAttempt([{ key: `review:${ip}`, limit: 120 }]))) {
    return { error: "Too many actions in a short time. Please try again in a few minutes." };
  }
  const link = await activeReviewLink(token);
  if (!link) return { error: "This review link is no longer active." };
  const name = ClientNameSchema.safeParse(formData.get("name") ?? "");
  if (!name.success) return { error: name.error.issues[0]?.message };
  const note = NoteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { error: note.error.issues[0]?.message };
  const rating = Number(formData.get("rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a rating from 1 to 5." };

  const saved = await prisma.clientReport.updateMany({
    where: { id: reportId, clientId: link.clientId, status: "SHARED" },
    data: { rating, feedback: note.data || null, feedbackBy: name.data, feedbackAt: new Date() },
  });
  if (saved.count === 0) return { error: "That report is no longer available." };
  const report = await prisma.clientReport.findUniqueOrThrow({ where: { id: reportId } });
  await notify([report.createdById, ...(await contentSignOffIds(link.client))], {
    type: "CLIENT_FEEDBACK",
    title: `${link.client.name} rated a report ${rating}/5`,
    body: note.data || name.data,
    link: `/client-reports/${reportId}`,
  });
  revalidatePath(`/review/${token}`);
  revalidatePath(`/client-reports/${reportId}`);
  return { ok: true };
}
