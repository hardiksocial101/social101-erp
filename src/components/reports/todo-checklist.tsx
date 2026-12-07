"use client";

import { useState, useTransition } from "react";
import { toggleTodoItem } from "@/app/actions/reports";

type Item = { id: string; description: string; completed: boolean; carriedFrom?: Date | null };

export function TodoChecklist({ items }: { items: Item[] }) {
  const [localItems, setLocalItems] = useState(items);
  const [, startTransition] = useTransition();

  function handleToggle(id: string, completed: boolean) {
    setLocalItems((prev) => prev.map((i) => (i.id === id ? { ...i, completed } : i)));
    startTransition(async () => {
      await toggleTodoItem(id, completed);
    });
  }

  if (localItems.length === 0) {
    return <p className="text-sm text-neutral-500">No tasks planned today.</p>;
  }

  return (
    <ul className="space-y-2">
      {localItems.map((item) => (
        <li key={item.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={item.completed}
            onChange={(e) => handleToggle(item.id, e.target.checked)}
            className="h-4 w-4 rounded border-neutral-300"
          />
          <span className={item.completed ? "text-neutral-400 line-through" : "text-neutral-700"}>
            {item.description}
          </span>
          {item.carriedFrom && (
            <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs text-neutral-600">
              from {item.carriedFrom.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
