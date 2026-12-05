"use client";

import { useActionState, useState } from "react";
import { createHoliday, type HolidayActionState } from "@/app/actions/holidays";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddHolidayDialog() {
  const [open, setOpen] = useState(false);
  // The dialog stays open when something is wrong, so the reason can be read.
  const [state, formAction, pending] = useActionState(async (previous: HolidayActionState, formData: FormData) => {
    const result = await createHoliday(previous, formData);
    if (!result?.error) setOpen(false);
    return result;
  }, undefined);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button>Add holiday</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add holiday</DialogTitle>
        </DialogHeader>
        <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required placeholder="Diwali" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" name="date" type="date" required />
          </div>
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <input type="checkbox" name="isOptional" className="h-4 w-4 rounded border-neutral-300" />
            Optional holiday
          </label>

          {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
