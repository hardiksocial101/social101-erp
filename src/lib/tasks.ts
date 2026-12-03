export type DueBucket = "overdue" | "today" | "upcoming" | "none";

/** `today` must be the IST-anchored UTC-midnight date from dateOnly(); due dates are stored the same way. */
export function dueBucket(dueDate: Date | null, status: string, today: Date): DueBucket {
  if (!dueDate || status === "DONE") return "none";
  const diff = dueDate.getTime() - today.getTime();
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  return "upcoming";
}

export function priorityVariant(priority: string) {
  if (priority === "URGENT") return "destructive" as const;
  if (priority === "HIGH") return "default" as const;
  return "secondary" as const;
}
