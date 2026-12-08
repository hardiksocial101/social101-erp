"use client";

import { useActionState } from "react";
import { checkOut } from "@/app/actions/attendance";
import { LocationCheckIn } from "@/components/attendance/location-check-in";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTime } from "@/lib/date";

export function CheckInCard({
  checkInTime,
  checkOutTime,
  worked,
  shift,
  needLocation = false,
  place,
}: {
  checkInTime: Date | null;
  checkOutTime: Date | null;
  worked?: string; // hours worked, once checked out
  shift?: string; // today's working hours
  needLocation?: boolean; // checking in shares this device's location
  place?: string | null; // where they checked in, e.g. "At the office"
}) {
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
        {checkInTime && place && <p className="text-xs text-neutral-500">{place}</p>}
        {shift && !checkOutTime && <p className="text-xs text-neutral-500">Today&apos;s hours: {shift}</p>}

        {!checkInTime ? (
          <div className="pt-2">
            <LocationCheckIn needLocation={needLocation} />
          </div>
        ) : (
          <form action={checkOutAction} className="pt-2">
            <Button type="submit" variant="outline" disabled={Boolean(checkOutTime) || checkOutPending}>
              {checkOutPending ? "Checking out…" : "Check out"}
            </Button>
          </form>
        )}
        {checkOutState?.error && <p className="text-sm text-destructive">{checkOutState.error}</p>}
      </CardContent>
    </Card>
  );
}
