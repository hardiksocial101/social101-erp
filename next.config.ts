import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers must be loaded by Node, not bundled: the SQLite adapter ships
  // a native binary that cannot be found once its code has been moved into a bundle.
  serverExternalPackages: ["@prisma/adapter-better-sqlite3", "@prisma/adapter-mariadb"],
  // Post images are uploaded through server actions (4 MB limit per image).
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};

export default nextConfig;
