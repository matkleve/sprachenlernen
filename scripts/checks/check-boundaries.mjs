#!/usr/bin/env node
/**
 * Gate: the folder boundaries that keep the repository navigable.
 *
 * 1. Product code never imports from the labs zone (features/labs, lib/labs).
 *    Labs are exempt from the token gate and need no spec; that is only safe
 *    while nothing a learner uses depends on them.
 * 2. lib/ never imports from features/, components/ or app/ (ARCHITECTURE.md).
 * 3. lib/ has exactly three root modules. A flat lib/ of 246 files is what
 *    this gate exists to prevent from growing back.
 * 4. app/globals.css does not import lab styles.
 */

import { globSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");
const problems = [];

const isLab = (f) => f.startsWith("features/labs/") || f.startsWith("lib/labs/");
// The lab routes are the one place product routing meets the zone.
const isLabRoute = (f) =>
  f.startsWith("app/(marketing)/dev/") ||
  f.startsWith("app/(app)/profile/dev/") ||
  /^app\/\(app\)\/[a-z-]*bisect\//.test(f);

// Known upward imports, frozen so the list can only shrink. Remove an entry in
// the same change that fixes it (tracked in the GitHub issue "lib/ imports
// upward in two places").
const KNOWN_UPWARD = new Set([
  "lib/platform/error-boundary.ts → @/features/app-shell/use-route-escape",
  "lib/lexicon/demonstration-sentence.ts → @/features/method-menu/readActiveMeaningRecall",
]);

const IMPORT = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

for (const file of globSync("{app,components,features,lib}/**/*.{ts,tsx,css}", { cwd: ROOT })) {
  const source = read(file);
  for (const [, spec] of source.matchAll(IMPORT)) {
    if (/^@\/(features|lib)\/labs\//.test(spec) && !isLab(file) && !isLabRoute(file)) {
      problems.push(`${file}  imports ${spec} — product code must not depend on labs`);
    }
    if (file.startsWith("lib/") && !isLab(file) && /^@\/(features|components|app)\//.test(spec)) {
      // Tests may render a feature to prove a lib contract end to end.
      if (!/\.test\.tsx?$/.test(file) && !KNOWN_UPWARD.has(`${file} → ${spec}`)) {
        problems.push(`${file}  imports ${spec} — lib/ never imports upward`);
      }
    }
  }
}

const ROOT_ALLOWED = new Set(["README.md", "utils.ts", "routes.ts", "errors.ts", "errors.test.ts"]);
for (const entry of readdirSync(join(ROOT, "lib"))) {
  if (statSync(join(ROOT, "lib", entry)).isDirectory()) continue;
  if (!ROOT_ALLOWED.has(entry)) {
    problems.push(`lib/${entry}  lives at the lib/ root — move it into a domain folder (lib/README.md)`);
  }
}

if (/@import\s+["'][^"']*labs/.test(read("app/globals.css"))) {
  problems.push("app/globals.css  imports lab styles — load them from app/(marketing)/dev/layout.tsx");
}

if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  console.error(`\n✗ boundaries: ${problems.length} problem(s) — see lib/README.md and features/labs/README.md`);
  process.exit(1);
}
console.log("✓ boundaries: labs are isolated, lib/ imports downward only, lib/ root is closed");
