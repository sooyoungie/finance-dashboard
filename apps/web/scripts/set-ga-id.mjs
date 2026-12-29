import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Injects the GA4 measurement ID into the production environment file before
// `ng build` reads it. A missing or malformed variable writes `null`, so the
// app builds and ships with analytics switched off instead of a dead tag.
const file = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "environments",
  "environment.prod.ts",
);

const raw = (process.env.GA_MEASUREMENT_ID ?? "").trim();
if (raw && !/^G-[A-Z0-9_-]+$/i.test(raw)) {
  throw new Error(
    `GA_MEASUREMENT_ID "${raw}" is not a GA4 measurement ID (expected G-XXXXXXXXXX).`,
  );
}

const line = raw ? `  gaMeasurementId: '${raw}',` : `  gaMeasurementId: null,`;
const source = readFileSync(file, "utf8");
if (!/^\s*gaMeasurementId:.*$/m.test(source)) {
  throw new Error(`gaMeasurementId line not found in ${file}`);
}
writeFileSync(file, source.replace(/^\s*gaMeasurementId:.*$/m, line));
