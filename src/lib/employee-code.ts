/**
 * The next unused code in the series of the most recently added person: after EMP008 comes EMP009.
 * `codes` is every code in use, newest first. Returns "" if the newest one doesn't end in a number.
 */
export function nextEmployeeCode(codes: string[]) {
  const latest = /^(.*?)(\d+)$/.exec(codes[0] ?? "");
  if (!latest) return "";
  const [, prefix, digits] = latest;
  let top = 0;
  for (const code of codes) {
    const m = /^(.*?)(\d+)$/.exec(code);
    if (m && m[1].toLowerCase() === prefix.toLowerCase()) top = Math.max(top, Number(m[2]));
  }
  return prefix + String(top + 1).padStart(digits.length, "0");
}
