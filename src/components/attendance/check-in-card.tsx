"use client";

import { useActionState } from "react";
import { checkIn, checkOut } from "@/app/actions/attendance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTime } from "@/lib/date";

export function CheckInCard({
  checkInTime,
  checkOutTime,
  worked,
  shift,
}: {
  checkInTime: Date | null;
  checkOutTime: Date | null;
  worked?: string; // hours worked, once checked out
  shift?: string; // today's working hours
}) {
  const [checkInState, checkInAction, checkInPending] = useActionState(checkIn, undefined);
  const [checkOutState, checkOutAction, checkOutPending] = useActionState(checkOut, undefined);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Today</CardTitle>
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
        {worked && (
          <div className="flex justify-between border-t pt-3 text-sm">
            <span className="text-neutral-500">Worked today</span>
            <span className="font-semibold text-neutral-900">{worked}</span>
          </div>
        )}
        {shift && !checkOutTime && <p className="text-xs text-neutral-500">Today&apos;s hours: {shift}</p>}

        <div className="flex gap-2 pt-2">
          {/* In-time is recorded at the first sign-in or app use of a working day; this is only a fallback. */}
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
              disabled={Boolean(checkOutTime) || checkOutPending}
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
