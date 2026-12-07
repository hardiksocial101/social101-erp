"use client";

import { useActionState } from "react";
import { correctAttendance } from "@/app/actions/attendance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** For HR and admins: set someone's check-in and check-out for a day. */
export function CorrectAttendanceForm({ people, today }: { people: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState(correctAttendance, undefined);
  const items = Object.fromEntries(people.map((p) => [p.id, p.name]));
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="correct-person">Person</Label>
          <Select name="employeeId" items={items}>
            <SelectTrigger id="correct-person" className="w-full">
              <SelectValue placeholder="Choose a person" />
            </SelectTrigger>
            <SelectContent>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="correct-date">Date</Label>
          <Input id="correct-date" name="date" type="date" max={today} defaultValue={today} required />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="correct-in">Check-in</Label>
          <Input id="correct-in" name="checkIn" type="time" required />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="correct-out">Check-out</Label>
          <Input id="correct-out" name="checkOut" type="time" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save times"}</Button>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-success">Saved. Hours and pay use the new times.</p>}
      </div>
      <p className="text-xs text-neutral-500">Replaces that day&apos;s times and notes who changed them. It shows in the activity log.</p>
    </form>
  );
}
