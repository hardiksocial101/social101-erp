import { FileLink } from "@/components/viewer/file-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { ActivityList } from "@/components/content/activity-list";
import { ReviewResponse } from "@/components/content/review-post";
import { StatusChip } from "@/components/content/status-chip";
import { ClientFeedbackForm } from "@/components/agency/work-forms";
import { ReportFigures } from "@/components/meta/report-view";
import { ClientSupportForm, RatingForm } from "@/components/portal/voice-forms";
import { ratingFieldsFor } from "@/lib/ratings";
import { AREA_LABEL } from "@/lib/agency";
import { Card, CardContent } from "@/components/ui/card";
import { CLIENT_VISIBLE_STATUSES, isReviewOverdue, parsePlatforms, PLATFORM_LABEL, type PostStatus } from "@/lib/content";
import { formatDate, formatDateTime } from "@/lib/date";
import { readSnapshot } from "@/lib/meta/report-types";
import { prisma } from "@/lib/prisma";
import { activeReviewLink } from "@/lib/review-link";
import { humanize } from "@/lib/utils";

// A private page: keep it out of search engines and never pass its address to other sites.
export const metadata: Metadata = {
  title: "Content review · Social101",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await activeReviewLink(token);
  if (!link) notFound();

  const posts = await prisma.socialPost.findMany({
    // Only posts that have been sent to the client at least once.
    where: { clientId: link.clientId, version: { gt: 0 } },
    include: {
      media: { select: { id: true, fileName: true, mimeType: true }, orderBy: { createdAt: "asc" } },
      activity: { where: { internal: false }, include: { author: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: [{ scheduledFor: "asc" }, { scheduledTime: "asc" }],
  });

  const reports = await prisma.clientReport.findMany({
    where: { clientId: link.clientId, status: "SHARED" },
    orderBy: [{ periodStart: "desc" }],
    take: 6,
  });

  const services = await prisma.clientService.findMany({ where: { clientId: link.clientId }, select: { service: true } });

  const visible = posts.filter((p) => CLIENT_VISIBLE_STATUSES.includes(p.status as PostStatus));
  const waiting = visible.filter((p) => p.status === "CLIENT_REVIEW");
  const approved = visible.filter((p) => p.status === "APPROVED");
  const published = visible.filter((p) => p.status === "PUBLISHED").reverse().slice(0, 10);
  const rejected = posts.filter((p) => p.status === "REJECTED");
  const revising = posts.filter((p) => p.status !== "REJECTED" && !CLIENT_VISIBLE_STATUSES.includes(p.status as PostStatus));

  const section = (title: string, list: typeof visible) =>
    list.length > 0 && (
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          {title} <span className="text-neutral-400">({list.length})</span>
        </h2>
        {list.map((p) => (
          <Card key={p.id}>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold break-words">{p.title}</h3>
                  <p className="text-xs text-neutral-500">
                    {formatDate(p.scheduledFor)}
                    {p.scheduledTime && ` at ${p.scheduledTime}`} · {humanize(p.format)} ·{" "}
                    {parsePlatforms(p.platforms).map((x) => PLATFORM_LABEL[x]).join(", ")}
                  </p>
                </div>
                {p.status === "CLIENT_REVIEW" ? (
                  <span className={`text-xs font-medium ${isReviewOverdue(p) ? "text-destructive" : "text-neutral-500"}`}>
                    {p.reviewDueAt && `${isReviewOverdue(p) ? "Was due" : "Please review by"} ${formatDateTime(p.reviewDueAt)}`}
                  </span>
                ) : (
                  <StatusChip status={p.status} />
                )}
              </div>

              {p.media.length > 0 && (
                <ul className={`grid gap-2 ${p.media.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                  {p.media.map((m) => (
                    <li key={m.id}>
                      <FileLink href={`/api/media/${m.id}?t=${token}`} mime={m.mimeType} name={m.fileName} className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/media/${m.id}?t=${token}`} alt={m.fileName} className="w-full rounded-xl border object-cover" />
                      </FileLink>
                    </li>
                  ))}
                </ul>
              )}

              {p.caption && <p className="text-sm break-words whitespace-pre-wrap">{p.caption}</p>}
              {p.assetUrl && (
                <FileLink href={p.assetUrl} name={p.title} className="block text-sm font-semibold break-all text-primary hover:underline">
                  Open video or design file
                </FileLink>
              )}

              {p.activity.length > 0 && (
                <ActivityList
                  forClient
                  entries={p.activity.map((a) => ({ ...a, authorName: a.author ? `${a.author.firstName} · Social101` : null }))}
                />
              )}

              {p.status !== "PUBLISHED" && (
                <ReviewResponse
                  key={`${p.version}-${p.activity.length}`}
                  token={token}
                  postId={p.id}
                  version={p.version}
                  awaiting={p.status === "CLIENT_REVIEW"}
                  revisionsLeft={Math.max(link.client.maxRevisionRounds - p.revisionsUsed, 0)}
                />
              )}
              {p.status === "PUBLISHED" && p.publishedUrl && (
                <FileLink href={p.publishedUrl} name={p.title} className="block text-sm font-semibold text-primary hover:underline">
                  View live post
                </FileLink>
              )}
            </CardContent>
          </Card>
        ))}
      </section>
    );

  return (
    <div className="mx-auto w-full max-w-2xl space-y-8 px-4 py-8 sm:py-12">
      <header className="space-y-6">
        <Logo />
        <div>
          <p className="eyebrow">Content review</p>
          <h1 className="page-title mt-2">
            For <span className="accent-serif text-[1.2em]">{link.client.name}</span>
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            {waiting.length === 0
              ? "Nothing is waiting for you right now."
              : `${waiting.length} ${waiting.length === 1 ? "post is" : "posts are"} waiting for your approval.`}
          </p>
        </div>
      </header>

      {section("Waiting for you", waiting)}

      {revising.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Being revised by our team</h2>
          {revising.map((p) => (
            <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-2xl border bg-card p-4 text-sm">
              <span className="font-medium break-words">{p.title}</span>
              <span className="text-neutral-500">{formatDate(p.scheduledFor)}</span>
            </div>
          ))}
        </section>
      )}

      {rejected.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Rejected</h2>
          {rejected.map((p) => (
            <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-2xl border bg-card p-4 text-sm">
              <span className="font-medium break-words">{p.title}</span>
              <span className="text-neutral-500">{formatDate(p.scheduledFor)} · not going ahead</span>
            </div>
          ))}
        </section>
      )}

      {section("Approved and scheduled", approved)}
      {section("Recently published", published)}

      {reports.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Reports</h2>
          {reports.map((r) => (
            <Card key={r.id}>
              <CardContent className="space-y-3 text-sm">
                <h3 className="font-semibold">
                  {humanize(r.cadence)} {AREA_LABEL[r.area].toLowerCase()} report · from {formatDate(r.periodStart)}
                </h3>
                <p className="break-words whitespace-pre-wrap">{r.summary}</p>
                {readSnapshot(r.data) && (
                  <details className="rounded-xl border p-3">
                    <summary className="cursor-pointer font-semibold text-primary">See the figures</summary>
                    <div className="mt-4"><ReportFigures snapshot={readSnapshot(r.data)!} /></div>
                  </details>
                )}
                {r.url && (
                  <FileLink href={r.url} name="Report" className="block font-semibold text-primary hover:underline">
                    Open the full report
                  </FileLink>
                )}
                {r.feedbackAt ? (
                  <p className="border-t pt-3 text-neutral-500">
                    {r.feedbackBy} rated this {r.rating}★. Thank you.
                  </p>
                ) : (
                  <ClientFeedbackForm token={token} reportId={r.id} />
                )}
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">How was last week?</h2>
        <Card><CardContent><RatingForm token={token} fields={ratingFieldsFor(services.map((s) => s.service)).map(({ key, label }) => ({ key, label }))} /></CardContent></Card>
        <details className="rounded-2xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Raise a request or complaint</summary>
          <div className="mt-3"><ClientSupportForm token={token} /></div>
        </details>
      </section>

      <p className="border-t pt-6 text-xs text-neutral-500">
        This is a private link for {link.client.name}. Anyone who has it can view and respond, so please share it only with
        your team.
      </p>
    </div>
  );
}
