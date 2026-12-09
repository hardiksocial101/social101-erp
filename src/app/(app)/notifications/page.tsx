import { markAllNotificationsRead, openNotification } from "@/app/actions/notifications";
import { AlertSettings } from "@/components/notifications/alert-settings";
import { Button } from "@/components/ui/button";
import { verifySession } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export default async function NotificationsPage() {
  const session = await verifySession();
  const items = await prisma.notification.findMany({
    where: { userId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="text-sm text-neutral-500">{unread ? `${unread} unread` : "You're all caught up."}</p>
        </div>
        {unread > 0 && (
          <form action={markAllNotificationsRead}>
            <Button type="submit" variant="outline">
              Mark all read
            </Button>
          </form>
        )}
      </div>

      <AlertSettings />

      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <form action={openNotification.bind(null, n.id)}>
              <button
                type="submit"
                className={cn(
                  "flex w-full cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 text-left transition-colors hover:bg-accent/60",
                  !n.read && "border-primary/30"
                )}
              >
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-neutral-200" : "bg-primary")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", !n.read && "font-semibold")}>{n.title}</span>
                  {n.body && <span className="block truncate text-sm text-neutral-500">{n.body}</span>}
                  <span className="block text-xs text-neutral-400">{formatDateTime(n.createdAt)}</span>
                </span>
              </button>
            </form>
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="text-sm text-neutral-500">Nothing yet. Task assignments, approvals and leave updates appear here.</p>}
    </div>
  );
}
