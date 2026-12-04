/** Reads a <input type="datetime-local"> value as India time. */
export function fromIstInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toIstInput(date: Date) {
  return new Date(date.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function nextFullHour() {
  return new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000);
}
