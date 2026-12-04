import Link from "next/link";
import { decideRetainer, withdrawRetainer } from "@/app/actions/billing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { pendingRetainers } from "@/lib/retainers";

type Pending = Awaited<ReturnType<typeof pendingRetainers>>[number];

const amount = (n: number) => (n ? `${rupees(n)} a month` : "no retainer");

/** One change waiting: admins decide it, the person who asked may take it back. */
export function PendingRetainer({ request, admin, mine, showClient }: { request: Pending; admin: boolean; mine: boolean; showClient?: boolean }) {
  return (
    <div className="space-y-2 text-sm">
      {showClient && <Link href={`/clients/${request.clientId}/billing`} className="block font-semibold hover:underline">{request.client.name}</Link>}
      <p>
        <span className="font-semibold">{amount(request.amount)}</span>
        <span className="text-neutral-500"> · now {amount(request.previous)}</span>
      </p>
      <p className="text-xs text-neutral-500">Asked by {request.requestedBy.firstName} {request.requestedBy.lastName} on {formatDate(request.createdAt)}</p>
      {request.note && <p className="break-words whitespace-pre-wrap text-neutral-700">{request.note}</p>}
      {admin ? (
        <form action={decideRetainer.bind(null, request.id)} className="flex flex-wrap gap-2">
          <Input name="note" maxLength={500} placeholder="Note (optional)" aria-label={`Note on ${request.client.name}`} className="max-w-xs" />
          <Button type="submit" name="decision" value="approve">Approve</Button>
          <Button type="submit" name="decision" value="reject" variant="destructive">Decline</Button>
        </form>
      ) : (
        <p className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
          Waiting for an admin to approve.
          {mine && <button type="submit" form={`withdraw-${request.id}`} className="cursor-pointer font-semibold text-primary hover:underline">Withdraw</button>}
        </p>
      )}
      {!admin && mine && <form id={`withdraw-${request.id}`} action={withdrawRetainer.bind(null, request.id)} />}
    </div>
  );
}

/** For the admin's dashboard. Shows nothing when nothing is waiting. */
export async function RetainerApprovals() {
  const pending = await pendingRetainers();
  if (!pending.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Retainers waiting for your approval ({pending.length})</CardTitle></CardHeader>
      <CardContent>
        <ul className="divide-y">
          {pending.map((r) => <li key={r.id} className="py-3 first:pt-0 last:pb-0"><PendingRetainer request={r} admin mine={false} showClient /></li>)}
        </ul>
      </CardContent>
    </Card>
  );
}
