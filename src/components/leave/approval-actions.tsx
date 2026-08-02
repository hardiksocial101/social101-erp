"use client";

import { useActionState } from "react";
import { decideLeaveRequest } from "@/app/actions/leave";
import { Button } from "@/components/ui/button";

export function ApprovalActions({ requestId }: { requestId: string }) {
  const approve = decideLeaveRequest.bind(null, requestId, "APPROVED");
  const reject = decideLeaveRequest.bind(null, requestId, "REJECTED");

  const [approveState, approveAction, approvePending] = useActionState(approve, undefined);
  const [rejectState, rejectAction, rejectPending] = useActionState(reject, undefined);

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <form action={approveAction}>
          <Button type="submit" size="sm" disabled={approvePending || rejectPending}>
            Approve
          </Button>
        </form>
        <form action={rejectAction}>
          <Button type="submit" size="sm" variant="outline" disabled={approvePending || rejectPending}>
            Reject
          </Button>
        </form>
      </div>
      {approveState?.error && <p className="text-xs text-destructive">{approveState.error}</p>}
      {rejectState?.error && <p className="text-xs text-destructive">{rejectState.error}</p>}
    </div>
  );
}
