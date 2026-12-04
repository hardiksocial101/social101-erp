// Decides how a file or link can be shown inside the app. Safe to use in the browser.

export type View = { type: "pdf" | "image" | "video" | "frame"; src: string };

/** Only these services are ever framed. Anything else opens as an ordinary link. */
function embed(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname;
  let m: RegExpMatchArray | null;
  if (host === "youtu.be" && (m = path.match(/^\/([\w-]{11})/))) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  if (host === "youtube.com" || host === "m.youtube.com") {
    const id = url.searchParams.get("v") ?? path.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "drive.google.com") {
    const id = path.match(/\/file\/d\/([\w-]+)/)?.[1] ?? (/^\/(open|uc)$/.test(path) ? url.searchParams.get("id") : null);
    return id && /^[\w-]+$/.test(id) ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  if (host === "docs.google.com" && (m = path.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/))) return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  if (host === "loom.com" && (m = path.match(/^\/(?:share|embed)\/([\w-]+)/))) return `https://www.loom.com/embed/${m[1]}`;
  if (host === "vimeo.com" && (m = path.match(/^\/(\d+)/))) return `https://player.vimeo.com/video/${m[1]}`;
  if (host === "canva.com" && (m = path.match(/^\/design\/([\w-]+)\/([\w-]+)\/(?:view|watch)/))) return `https://www.canva.com/design/${m[1]}/${m[2]}/view?embed`;
  if (host === "instagram.com" && (m = path.match(/^\/(?:p|reel|tv)\/([\w-]+)/))) return `https://www.instagram.com/p/${m[1]}/embed`;
  return null;
}

/** Pass the file type for files stored in the app; links are judged by their address. */
export function viewOf(href: string, mime?: string | null): View | null {
  if (href.startsWith("/")) {
    if (mime === "application/pdf") return { type: "pdf", src: href };
    if (mime?.startsWith("image/")) return { type: "image", src: href };
    if (mime?.startsWith("video/")) return { type: "video", src: href };
    return null;
  }
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const framed = embed(url);
  if (framed) return { type: "frame", src: framed };
  if (url.protocol !== "https:") return null;
  if (/\.(mp4|webm|mov|m4v)$/i.test(url.pathname)) return { type: "video", src: href };
  if (/\.(png|jpe?g|gif|webp)$/i.test(url.pathname)) return { type: "image", src: href };
  return null;
}
