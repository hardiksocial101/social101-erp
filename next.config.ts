import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/** What a page is allowed to load, and who may put it in a frame. */
function contentPolicy(framedBy: string[]) {
  return [
    "default-src 'self'",
    // Next writes small inline scripts into each page; PDF viewing compiles a little WebAssembly.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data: blob:",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    // The services src/lib/media.ts shows inside the app.
    "frame-src 'self' https://www.youtube-nocookie.com https://drive.google.com https://docs.google.com https://www.loom.com https://player.vimeo.com https://www.canva.com https://www.instagram.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${["'self'", ...framedBy].join(" ")}`,
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

// Only the company website may embed the enquiry form.
const website = ["https://social101.in", "https://www.social101.in", ...(process.env.WEBSITE_ORIGIN ?? "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter((o) => /^https:\/\/[\w.-]+(:\d+)?$/.test(o))];

const nextConfig: NextConfig = {
  // Database drivers must be loaded by Node, not bundled: the SQLite adapter ships
  // a native binary that cannot be found once its code has been moved into a bundle.
  serverExternalPackages: ["@prisma/adapter-better-sqlite3", "@prisma/adapter-mariadb"],
  // Post images are uploaded through server actions (4 MB limit per image).
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
          { key: "Content-Security-Policy", value: contentPolicy([]) },
        ],
      },
      // Later rules win, so the enquiry form gets its own policy and no blanket frame ban.
      { source: "/enquire", headers: [{ key: "Content-Security-Policy", value: contentPolicy(website) }] },
      { source: "/((?!enquire$).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
};

export default nextConfig;
