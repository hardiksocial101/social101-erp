"use client";

import { useActionState } from "react";
import { checkIn, checkOut } from "@/app/actions/attendance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTime } from "@/lib/date";

export function CheckInCard({
  checkInTime,
  checkOutTime,
}: {
  checkInTime: Date | null;
  checkOutTime: Date | null;
}) {
  const [checkInState, checkInAction, checkInPending] = useActionState(checkIn, undefined);
  const [checkOutState, checkOutAction, checkOutPending] = useActionState(checkOut, undefined);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-neutral-500">Today</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between text-sm">
          <span className="text-neutral-500">In time</span>
          <span className="font-medium text-neutral-900">{formatTime(checkInTime)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-neutral-500">Check-out</span>
          <span className="font-medium text-neutral-900">{formatTime(checkOutTime)}</span>
        </div>

        <div className="flex gap-2 pt-2">
          {/* In-time is recorded automatically at first login; this is only a fallback. */}
          {!checkInTime && (
            <form action={checkInAction}>
              <Button type="submit" disabled={checkInPending}>
                {checkInPending ? "Checking in…" : "Check in"}
              </Button>
            </form>
          )}
          <form action={checkOutAction}>
            <Button
              type="submit"
              variant="outline"
              disabled={!checkInTime || Boolean(checkOutTime) || checkOutPending}
            >
              {checkOutPending ? "Checking out…" : "Check out"}
            </Button>
          </form>
        </div>

        {checkInState?.error && <p className="text-sm text-destructive">{checkInState.error}</p>}
        {checkOutState?.error && <p className="text-sm text-destructive">{checkOutState.error}</p>}
      </CardContent>
    </Card>
  );
}
