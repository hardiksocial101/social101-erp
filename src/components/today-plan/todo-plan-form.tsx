"use client";

import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import { submitTodoList } from "@/app/actions/today-plan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TodoPlanForm({ initialItems }: { initialItems: string[] }) {
  const [state, formAction, pending] = useActionState(submitTodoList, undefined);
  const [rows, setRows] = useState<number[]>(
    initialItems.length > 0 ? initialItems.map((_, i) => i) : [0]
  );

  return (
    <form action={formAction} className="space-y-3">
      {rows.map((rowId, index) => (
        <div key={rowId} className="flex items-center gap-2">
          <Input
            name="item"
            defaultValue={initialItems[index] ?? ""}
            placeholder={`Task ${index + 1}`}
            required={rows.length === 1}
          />
          {rows.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setRows((r) => r.filter((id) => id !== rowId))}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setRows((r) => [...r, Math.max(...r) + 1])}
      >
        <Plus className="size-4" />
        Add task
      </Button>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Submit for the day"}
        </Button>
      </div>
    </form>
  );
}
