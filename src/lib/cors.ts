/** These two endpoints carry no sign-in, so the website may call them from the browser. */
export function corsHeaders(origin: string | null) {
  const allowed = (process.env.WEBSITE_ORIGIN ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  const value = allowed.length === 0 ? "*" : origin && allowed.includes(origin) ? origin : allowed[0];
  return { "Access-Control-Allow-Origin": value, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
}
