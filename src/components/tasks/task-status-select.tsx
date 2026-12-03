"use client";

import { useState, useTransition } from "react";
import { updateTaskStatus } from "@/app/actions/tasks";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TaskStatus } from "@/lib/validations/task";
import { humanize } from "@/lib/utils";

const items = Object.fromEntries(TaskStatus.map((s) => [s, humanize(s)]));

export function TaskStatusSelect({ taskId, status, disabled }: { taskId: string; status: string; disabled?: boolean }) {
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleChange(next: string | null) {
    if (!next || next === value) return;
    const previous = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const result = await updateTaskStatus(taskId, next);
      if (result?.error) {
        setValue(previous);
        setError(result.error);
      }
    });
  }

  return (
    <div>
      <Select items={items} value={value} onValueChange={handleChange} disabled={disabled || pending}>
        <SelectTrigger size="sm" className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TaskStatus.map((s) => (
            <SelectItem key={s} value={s}>
              {humanize(s)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
