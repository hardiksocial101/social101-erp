import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updatePost, type PostStep } from "@/app/actions/content";
import { ActivityList } from "@/components/content/activity-list";
import { CommentForm } from "@/components/content/comment-form";
import { MediaManager } from "@/components/content/media-manager";
import { PostForm } from "@/components/content/post-form";
import { StatusChip } from "@/components/content/status-chip";
import { WorkflowPanel } from "@/components/content/workflow-panel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { postScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { EDITABLE_STATUSES, isReviewOverdue, parsePlatforms, PLATFORM_LABEL, type PostStatus } from "@/lib/content";
import { awayNotes } from "@/lib/availability";
import { formatDate, formatDateTime } from "@/lib/date";
import { canEditPost, canSignOffContent } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("content");

  const post = await prisma.socialPost.findFirst({
    where: { id, AND: [postScope(session)] },
    include: {
      client: true,
      assignee: true,
      createdBy: true,
      // Image bytes are never loaded here; the browser fetches each one separately.
      media: { select: { id: true, fileName: true }, orderBy: { createdAt: "asc" } },
      activity: { include: { author: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!post) notFound();

  const status = post.status as PostStatus;
  const canEdit = canEditPost(session, post);
  const signOff = canSignOffContent(session, post.client);
  const editable = canEdit && EDITABLE_STATUSES.includes(status);

  const steps: PostStep[] = [];
  if ((status === "DRAFT" || status === "CHANGES_REQUESTED") && canEdit) steps.push("submit");
  if (status === "INTERNAL_REVIEW" && signOff) steps.push("send", "return");
  if (status === "CLIENT_REVIEW" && signOff) steps.push("recall");
  if (status === "APPROVED") {
    if (canEdit) steps.push("publish");
    if (signOff) steps.push("reopen");
  }
  if (signOff && status !== "PUBLISHED" && status !== "REJECTED") steps.push("reject");
  if (status === "REJECTED" && canEdit) steps.push("rework");

  const away = await awayNotes();
  const employees = editable
    ? await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } })
    : [];
  const platforms = parsePlatforms(post.platforms);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/content" className="eyebrow hover:underline">
            Content
          </Link>
          <h1 className="page-title mt-1 break-words">{post.title}</h1>
          <p className="text-sm text-neutral-500">
            <Link href={`/clients/${post.clientId}`} className="hover:underline">
              {post.client.name}
            </Link>{" "}
            · {formatDate(post.scheduledFor)}
            {post.scheduledTime && ` at ${post.scheduledTime}`} · {humanize(post.format)} ·{" "}
            {platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}
          </p>
        </div>
        <StatusChip status={post.status} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Images</CardTitle>
            </CardHeader>
            <CardContent>
              <MediaManager postId={post.id} media={post.media} editable={editable} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{editable ? "Post details" : "Caption"}</CardTitle>
            </CardHeader>
            <CardContent>
              {editable ? (
                <PostForm
                  key={post.updatedAt.getTime()}
                  action={updatePost.bind(null, post.id)}
                  employees={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}${away.has(e.id) ? ` · ${away.get(e.id)}` : ""}` }))}
                  defaults={{
                    title: post.title,
                    caption: post.caption,
                    platforms,
                    format: post.format,
                    scheduledFor: post.scheduledFor.toISOString().slice(0, 10),
                    scheduledTime: post.scheduledTime ?? "",
                    assetUrl: post.assetUrl ?? "",
                    assigneeId: post.assigneeId ?? "",
                  }}
                  submitLabel="Save changes"
                />
              ) : (
                <div className="space-y-3 text-sm">
                  <p className="break-words whitespace-pre-wrap">{post.caption || "No caption."}</p>
                  {post.assetUrl && (
                    <FileLink href={post.assetUrl} name={post.title} className="block font-semibold break-all text-primary hover:underline">
                      Open linked file
                    </FileLink>
                  )}
                  {!EDITABLE_STATUSES.includes(status) && (
                    <p className="text-xs text-neutral-500">{status === "REJECTED" ? "Rejected. Rework it as a draft to edit it again." : "Locked, so the client approves exactly what you see here."}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Approval</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-1.5 text-sm">
                <Row label="Created by" value={`${post.createdBy.firstName} ${post.createdBy.lastName}`} />
                <Row label="Assigned to" value={post.assignee ? `${post.assignee.firstName} ${post.assignee.lastName}` : "Unassigned"} />
                <Row label="Client revisions used" value={`${post.revisionsUsed} of ${post.client.maxRevisionRounds}`} />
                {status === "CLIENT_REVIEW" && post.reviewDueAt && (
                  <Row label={isReviewOverdue(post) ? "Overdue since" : "Client review due"} value={formatDateTime(post.reviewDueAt)} alert={isReviewOverdue(post)} />
                )}
                {post.approvedAt && <Row label="Approved by" value={`${post.approvedByName} · ${formatDateTime(post.approvedAt)}`} />}
                {post.publishedAt && <Row label="Published" value={formatDateTime(post.publishedAt)} />}
              </dl>
              {post.publishedUrl && (
                <FileLink href={post.publishedUrl} name={post.title} className="block text-sm font-semibold text-primary hover:underline">
                  View live post
                </FileLink>
              )}
              <WorkflowPanel
                postId={post.id}
                seenAt={post.updatedAt.getTime()}
                steps={steps}
                canDelete={status === "DRAFT" && post.version === 0 && (signOff || post.createdById === session.employeeId)}
              />
              {status === "CLIENT_REVIEW" && (
                <p className="text-xs text-neutral-500">
                  The client reviews this through their private link, found on the{" "}
                  <Link href={`/clients/${post.clientId}`} className="font-semibold text-primary hover:underline">
                    client page
                  </Link>
                  .
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Conversation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ActivityList
                entries={post.activity.map((a) => ({
                  ...a,
                  authorName: a.author ? `${a.author.firstName} ${a.author.lastName}` : null,
                }))}
              />
              <CommentForm key={post.activity.length} postId={post.id} canMessageClient={canEdit} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-neutral-500">{label}</dt>
      <dd className={`text-right font-medium ${alert ? "text-destructive" : ""}`}>{value}</dd>
    </div>
  );
}
