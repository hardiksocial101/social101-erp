// The PDF viewer runs part of its work in a separate script, which has to be served as a plain file.
// It is saved as .js because the live host sends .mjs files as plain text, which browsers refuse to run.
import { copyFileSync, mkdirSync, rmSync } from "node:fs";

mkdirSync("public", { recursive: true });
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "public/pdf.worker.min.js");
rmSync("public/pdf.worker.min.mjs", { force: true });
