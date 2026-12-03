"use client";

import { useTransition } from "react";
import { Printer } from "lucide-react";
import { deleteRun, recalculateRun, setRunStatus } from "@/app/actions/payroll";
import { Button } from "@/components/ui/button";

export function RunActions({ runId, status, isAdmin }: { runId: string; status: string; isAdmin: boolean }) {
  const [busy, start] = useTransition();
  const run = (question: string | null, action: () => Promise<unknown>) => () => {
    if (!question || window.confirm(question)) start(async () => void (await action()));
  };
  return (
    <div className="flex flex-wrap gap-2">
      {status === "DRAFT" && (
        <>
          <Button variant="outline" disabled={busy} onClick={run(null, () => recalculateRun(runId))}>
            Recalculate
          </Button>
          <Button disabled={busy} onClick={run("Finalise this month? Staff will be able to see their payslips.", () => setRunStatus(runId, "FINAL"))}>
            Finalise
          </Button>
          <Button variant="ghost" disabled={busy} onClick={run("Delete this draft pay run?", () => deleteRun(runId))}>
            Delete draft
          </Button>
        </>
      )}
      {status === "FINAL" && (
        <>
          <Button disabled={busy} onClick={run("Mark every salary in this run as paid?", () => setRunStatus(runId, "PAID"))}>
            Mark as paid
          </Button>
          {isAdmin && (
            <Button variant="outline" disabled={busy} onClick={run("Reopen this month? Staff won't see these payslips until you finalise again.", () => setRunStatus(runId, "DRAFT"))}>
              Reopen
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function PrintButton() {
  return (
    <Button variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer /> Print or save as PDF
    </Button>
  );
}
