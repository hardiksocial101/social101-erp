/** Counts weekdays (Mon-Fri) between two dates, inclusive. Doesn't yet exclude company holidays. */
export function countLeaveDays(start: Date, end: Date) {
  let days = 0;
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const last = new Date(end);
  last.setHours(0, 0, 0, 0);

  while (cursor <= last) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) days++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
