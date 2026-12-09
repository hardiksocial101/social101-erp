import Link from "next/link";
import { notFound } from "next/navigation";
import { AllocateForm, AssetForm, CancelRequest, RequestDecision, RequestForm, ReturnForm } from "@/components/assets/forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { canManageAssets, categoryLabel, conditionLabel, statusLabel } from "@/lib/assets";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";

const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("assets");
  const manage = canManageAssets(session.role);

  const asset = await prisma.asset.findUnique({
    where: { id },
    include: {
      allocations: { orderBy: { allocatedAt: "desc" }, include: { employee: { select: { firstName: true, lastName: true } }, allocatedBy: { select: { firstName: true, lastName: true } }, receivedBy: { select: { firstName: true, lastName: true } } } },
      requests: { where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, include: { requestedBy: { select: { firstName: true, lastName: true } } } },
    },
  });
  if (!asset) notFound();

  const holder = asset.allocations.find((a) => !a.returnedAt);
  const mineWaiting = asset.requests.find((r) => r.requestedById === session.employeeId);
  const today = dateOnly();
  const people = manage ? await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } }) : [];
  const askedFirst = asset.requests[0];
  const canAsk = !["LOST", "RETIRED"].includes(asset.status) && holder?.employeeId !== session.employeeId && !mineWaiting;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm text-neutral-500">
          <Link href="/assets" className="hover:underline">Company assets</Link> / {asset.tag}
        </p>
        <h1 className="page-title">{asset.name}</h1>
        <p className="mt-1 text-sm text-neutral-600">
          {categoryLabel(asset.category)} · {statusLabel(asset.status)} · {conditionLabel(asset.condition)} condition
          {asset.serial ? ` · serial ${asset.serial}` : ""}
          {asset.purchasedOn ? ` · bought ${formatDate(asset.purchasedOn)}` : ""}
        </p>
        {asset.notes && <p className="mt-1 text-sm text-neutral-600">{asset.notes}</p>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{holder ? "With" : "Not with anyone"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {holder ? (
            <>
              <p>
                <strong>{name(holder.employee)}</strong> since {formatDate(holder.allocatedAt)}
                {holder.purpose ? ` · ${holder.purpose}` : ""}
                {holder.dueBackOn ? <span className={holder.dueBackOn < today ? "text-destructive" : undefined}> · back by {formatDate(holder.dueBackOn)}{holder.dueBackOn < today ? " (overdue)" : ""}</span> : ""}
              </p>
              {manage && <ReturnForm allocationId={holder.id} />}
            </>
          ) : manage && asset.status === "AVAILABLE" ? (
            <AllocateForm
              assetId={asset.id}
              people={people.map((p) => ({ id: p.id, name: name(p) }))}
              defaultPerson={askedFirst?.requestedById}
              defaultPurpose={askedFirst?.purpose}
              defaultBack={askedFirst?.neededUntil?.toISOString().slice(0, 10)}
            />
          ) : (
            <p className="text-neutral-500">{asset.status === "AVAILABLE" ? "It is available. Ask below if you need it." : `It is ${statusLabel(asset.status).toLowerCase()}.`}</p>
          )}
        </CardContent>
      </Card>

      {(asset.requests.length > 0 || canAsk) && (
        <Card>
          <CardHeader>
            <CardTitle>Requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {asset.requests.map((r) => (
              <div key={r.id} className="text-sm">
                <p>
                  <strong>{name(r.requestedBy)}</strong> from {formatDate(r.neededFrom)}
                  {r.neededUntil ? ` to ${formatDate(r.neededUntil)}` : ""}: {r.purpose}
                </p>
                {manage && <RequestDecision requestId={r.id} canHandOver={asset.status === "AVAILABLE"} />}
                {r.requestedById === session.employeeId && <div className="mt-2"><CancelRequest requestId={r.id} /></div>}
              </div>
            ))}
            {canAsk && (
              <div className="rounded-xl border p-3">
                <p className="mb-3 text-sm font-semibold">{holder ? `Ask for this. ${name(holder.employee)} has it now, so HR will arrange the swap.` : "Ask for this"}</p>
                <RequestForm assetId={asset.id} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {asset.allocations.length === 0 ? (
            <p className="text-sm text-neutral-500">Never handed out.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {asset.allocations.map((a) => (
                <li key={a.id}>
                  <p>
                    <strong>{name(a.employee)}</strong> · {formatDate(a.allocatedAt)} to {a.returnedAt ? formatDate(a.returnedAt) : "now"}
                  </p>
                  <p className="text-neutral-500">
                    Given by {name(a.allocatedBy)} in {conditionLabel(a.conditionOut).toLowerCase()} condition{a.purpose ? ` · ${a.purpose}` : ""}
                    {a.returnedAt && a.receivedBy ? ` · back to ${name(a.receivedBy)} in ${conditionLabel(a.conditionIn).toLowerCase()} condition${a.returnNote ? `: ${a.returnNote}` : ""}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {manage && (
        <Card>
          <CardHeader>
            <CardTitle>Edit item</CardTitle>
          </CardHeader>
          <CardContent>
            <AssetForm
              assetId={asset.id}
              defaults={{ name: asset.name, category: asset.category, serial: asset.serial, notes: asset.notes, purchasedOn: asset.purchasedOn?.toISOString().slice(0, 10), condition: asset.condition, status: asset.status }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
