"use server";

// Actions available to a client through a private review link, without an account.
// Everything here must be authorised by the token alone.
import { revalidatePath } from "next/cache";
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
  if (!["approve", "changes", "comment"].includes(decision)) return { error: "Unknown action." };

  const name = ClientNameSchema.safeParse(formData.get("name") ?? "");
  if (!name.success) return { error: name.error.issues[0]?.message };
  const note = NoteSchema.safeParse(formData.get("note") ?? "");
  if (!note.success) return { error: note.error.issues[0]?.message };
  if (decision !== "approve" && !note.data) {
    return { error: decision === "changes" ? "Tell us what you'd like changed." : "Write your comment first." };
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
            : { status: "CHANGES_REQUESTED", revisionsUsed: { increment: 1 }, reviewDueAt: null },
      });
      if (result.count === 0) return false;
      await tx.postActivity.create({
        data: {
          ...entry,
          kind: decision === "approve" ? "APPROVED" : "CHANGES",
          body: note.data || "Approved",
        },
      });
      return true;
    });
    if (!done) return { error: CHANGED };
  }

  const what = { approve: "approved", changes: "asked for changes on", comment: "commented on" }[decision as "approve" | "changes" | "comment"];
  await notify([post.createdById, post.assigneeId, ...(await contentSignOffIds(link.client.accountManagerId))], {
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
