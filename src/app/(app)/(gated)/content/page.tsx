import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { StatusChip } from "@/components/content/status-chip";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { clientScope, postScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import {
  isMonthKey,
  isReviewOverdue,
  monthKey,
  monthRange,
  parsePlatforms,
  PLATFORM_LABEL,
  PostStatus,
  shiftMonth,
  STATUS_META,
} from "@/lib/content";
import { dateOnly, formatDate } from "@/lib/date";
import { ensureDaysList } from "@/lib/days";
import { onCalendar, sectorsForIndustry } from "@/lib/festivals";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

type Search = { month?: string; client?: string; status?: string };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const chip = "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors";
const chipOn = "border-primary bg-primary text-primary-foreground";
const chipOff = "border-input bg-card text-neutral-600 hover:bg-accent";

export default async function ContentPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireModule("content");
  const params = await searchParams;
  const today = dateOnly();
  const month = isMonthKey(params.month) ? params.month : monthKey(today);
  const { start, end } = monthRange(month);
  const status = (PostStatus as readonly string[]).includes(params.status ?? "") ? params.status : undefined;
  const clientFilter = params.client || undefined;
  const byClient = clientFilter ? { clientId: clientFilter } : {};

  await ensureDaysList();
  const chosen = clientFilter ? await prisma.client.findFirst({ where: { id: clientFilter, AND: [clientScope(session)] }, select: { industry: true } }) : null;
  // Festivals and national days, plus the special days that suit the client being viewed.
  const festivals = (await prisma.festival.findMany({ where: { date: { gte: start, lt: end } }, orderBy: [{ date: "asc" }, { name: "asc" }] }))
    .filter((f) => onCalendar(f, chosen ? sectorsForIndustry(chosen.industry) : undefined));
  const [clients, posts, waiting] = await Promise.all([
    prisma.client.findMany({ where: { status: { not: "CHURNED" }, AND: [clientScope(session)] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.socialPost.findMany({
      // A status filter lists everything in that state; otherwise the chosen month is shown.
      where: { ...byClient, ...(status ? { status } : { scheduledFor: { gte: start, lt: end } }), AND: [postScope(session)] },
      include: { client: { select: { name: true } } },
      orderBy: [{ scheduledFor: "asc" }, { scheduledTime: "asc" }],
    }),
    prisma.socialPost.findMany({
      where: { ...byClient, status: { in: ["INTERNAL_REVIEW", "CLIENT_REVIEW", "CHANGES_REQUESTED", "REJECTED"] }, AND: [postScope(session)] },
      select: { status: true, reviewDueAt: true },
    }),
  ]);

  const href = (next: Search) => {
    const merged = { month, client: clientFilter, status, ...next };
    const query = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1])));
    return `/content?${query}`;
  };

  const tiles = [
    { key: "INTERNAL_REVIEW", label: "Waiting for internal review" },
    { key: "CLIENT_REVIEW", label: "Waiting for clients" },
    { key: "CHANGES_REQUESTED", label: "Changes requested" },
    { key: "REJECTED", label: "Rejected" },
  ];
  const overdue = waiting.filter((p) => isReviewOverdue(p)).length;

  const monthLabel = start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const leading = (start.getUTCDay() + 6) % 7; // Monday-first grid
  const dayCount = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  const cells = Array.from({ length: Math.ceil((leading + dayCount) / 7) * 7 }, (_, i) => {
    const day = i - leading + 1;
    return day >= 1 && day <= dayCount ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), day)) : null;
  });
  const newHref = (date?: string) =>
    `/content/new?${new URLSearchParams({ ...(clientFilter && { client: clientFilter }), ...(date && { date }) })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Content</h1>
          <p className="text-sm text-neutral-500">Plan posts and get them approved.</p>
        </div>
        <Button
          nativeButton={false}
          render={
            <Link href={newHref()}>
              <Plus /> New post
            </Link>
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.key} href={href({ status: status === t.key ? "" : t.key })}>
            <Card className={cn("h-full transition-transform hover:-translate-y-0.5", status === t.key && "ring-2 ring-primary")}>
              <CardContent>
                <p className="text-sm text-neutral-500">{t.label}</p>
                <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
                  {waiting.filter((p) => p.status === t.key).length}
                </p>
                {t.key === "CLIENT_REVIEW" && overdue > 0 && (
                  <p className="mt-1 text-xs font-medium text-destructive">{overdue} past the review deadline</p>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={href({ client: "" })} className={cn(chip, clientFilter ? chipOff : chipOn)}>
          All clients
        </Link>
        {clients.map((c) => (
          <Link key={c.id} href={href({ client: c.id })} className={cn(chip, clientFilter === c.id ? chipOn : chipOff)}>
            {c.name}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {status ? (
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">All posts: {STATUS_META[status as PostStatus].label}</h2>
            <Link href={href({ status: "" })} className="text-sm font-semibold text-primary hover:underline">
              Back to calendar
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link href={href({ month: shiftMonth(month, -1) })} aria-label="Previous month" className="grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent">
              <ChevronLeft className="size-4" />
            </Link>
            <h2 className="min-w-40 text-center text-lg font-semibold">{monthLabel}</h2>
            <Link href={href({ month: shiftMonth(month, 1) })} aria-label="Next month" className="grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent">
              <ChevronRight className="size-4" />
            </Link>
          </div>
        )}
      </div>

      {!status && (
        <div className="hidden overflow-hidden rounded-2xl border bg-card lg:block">
          <div className="grid grid-cols-7 border-b">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-3 py-2 text-[0.7rem] font-semibold tracking-[0.12em] text-neutral-500 uppercase">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((date, i) => {
              const iso = date?.toISOString().slice(0, 10);
              const dayPosts = date ? posts.filter((p) => p.scheduledFor.getTime() === date.getTime()) : [];
              const isToday = date?.getTime() === today.getTime();
              return (
                <div key={i} className={cn("group min-h-28 min-w-0 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0", !date && "bg-muted/50")}>
                  {date && (
                    <>
                      <div className="mb-1 flex items-center justify-between">
                        <span className={cn("grid size-6 place-items-center rounded-full text-xs font-medium", isToday ? "bg-primary text-primary-foreground" : "text-neutral-500")}>
                          {date.getUTCDate()}
                        </span>
                        <Link href={newHref(iso)} aria-label={`New post on ${formatDate(date)}`} className="grid size-6 place-items-center rounded-full text-neutral-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent focus-visible:opacity-100">
                          <Plus className="size-3.5" />
                        </Link>
                      </div>
                      {festivals.filter((f) => f.date.getTime() === date.getTime()).map((f) => (
                        <p key={f.id} title={f.check ? `${f.name} (confirm date)` : f.name} className="mb-1 truncate rounded-md bg-[#fbf0d9] px-1.5 text-[0.65rem] font-semibold text-warning">
                          {f.name}{f.check && " ?"}
                        </p>
                      ))}
                      <div className="space-y-1">
                        {dayPosts.map((p) => (
                          <Link key={p.id} href={`/content/${p.id}`} title={`${p.title} · ${STATUS_META[p.status as PostStatus]?.label}`} className="block rounded-lg bg-muted px-2 py-1.5 transition-colors hover:bg-accent">
                            <span className="flex items-center gap-1.5">
                              <span className={cn("size-1.5 shrink-0 rounded-full", STATUS_META[p.status as PostStatus]?.dot)} />
                              <span className="truncate text-xs font-medium">{p.title}</span>
                            </span>
                            <span className="block truncate pl-3 text-[0.65rem] text-neutral-500">{p.client.name}</span>
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!status && (
        <p className="text-xs text-neutral-500">
          {festivals.length > 0 && <>This month: {festivals.map((f) => `${f.date.getUTCDate()} ${f.name}${f.check ? " (confirm)" : ""}`).join(" · ")}. </>}
          <Link href={`/festivals?month=${month}${clientFilter ? `&client=${clientFilter}` : ""}`} className="font-semibold text-primary hover:underline">All festivals &amp; days</Link> ·{" "}
          <Link href={clientFilter ? `/ideas?client=${clientFilter}` : "/ideas"} className="font-semibold text-primary hover:underline">Ideaboard</Link>
        </p>
      )}

      {/* List view: always on small screens, and for status filters. */}
      <div className={cn("space-y-3", !status && "lg:hidden")}>
        {posts.length === 0 && <p className="text-sm text-neutral-500">No posts here yet.</p>}
        {posts.map((p) => (
          <Link key={p.id} href={`/content/${p.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 transition-colors hover:bg-accent/50">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{p.title}</p>
              <p className="text-xs text-neutral-500">
                {formatDate(p.scheduledFor)} · {p.client.name} · {parsePlatforms(p.platforms).map((x) => PLATFORM_LABEL[x]).join(", ")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isReviewOverdue(p) && <span className="text-xs font-medium text-destructive">Overdue</span>}
              <StatusChip status={p.status} />
            </div>
          </Link>
        ))}
      </div>

      {!status && (
        <ul className="hidden flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500 lg:flex">
          {PostStatus.map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", STATUS_META[s].dot)} /> {STATUS_META[s].label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
