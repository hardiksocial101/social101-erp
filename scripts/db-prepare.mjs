// Runs before `next build`: generates the Prisma client for the configured database
// and, for MySQL, applies any pending migrations.
import "dotenv/config";
import { execSync } from "node:child_process";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to the environment variables and build again.");
  process.exit(1);
}

const run = (command) => execSync(command, { stdio: "inherit" });

if (url.startsWith("mysql:")) {
  run("node scripts/make-mysql-schema.mjs");
  run("npx prisma generate");
  // Set SKIP_DB_MIGRATE=1 if the build machine cannot reach the database.
  if (process.env.SKIP_DB_MIGRATE !== "1") run("npx prisma migrate deploy");
} else {
  run("npx prisma generate");
}
