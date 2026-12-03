import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// SQLite locally, MySQL on the live server; the scheme of DATABASE_URL decides.
export function createDbAdapter(url: string = process.env.DATABASE_URL ?? "file:./dev.db") {
  if (!url.startsWith("mysql:")) return new PrismaBetterSqlite3({ url });

  const parsed = new URL(url);
  return new PrismaMariaDb({
    host: parsed.hostname,
    port: Number(parsed.port || 3306),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.slice(1),
    connectionLimit: 5, // shared hosting caps connections per database user
  });
}
