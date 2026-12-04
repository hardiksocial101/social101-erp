import "server-only";

/**
 * Sends a stored file. PDFs, images and videos are shown in place unless a copy is asked for with
 * ?download=1. Byte ranges are honoured, which phones need in order to play and skip through video.
 */
export function fileResponse(request: Request, data: Uint8Array, file: { mime: string; name: string; cache?: string }) {
  const viewable = file.mime === "application/pdf" || /^(image|video)\//.test(file.mime);
  const inline = viewable && !new URL(request.url).searchParams.has("download");
  const bytes = new Uint8Array(data);
  const headers: Record<string, string> = {
    "Content-Type": file.mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": file.cache ?? "private, no-store",
    "Accept-Ranges": "bytes",
  };

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    const start = range[1] ? Number(range[1]) : Math.max(size - Number(range[2]), 0);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const part = bytes.slice(start, end + 1);
    return new Response(part, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(part.length) } });
  }
  return new Response(bytes, { headers: { ...headers, "Content-Length": String(bytes.length) } });
}
