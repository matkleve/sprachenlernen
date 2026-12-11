import { readFileSync } from "node:fs";
import { join } from "node:path";

import { loadSources, type Source } from "@/lib/content/coverage";

/**
 * A frozen Spanish catalogue for tests that assert *which* source wins.
 *
 * Ranking tests used to read data/content/es.json. Every time the live
 * catalogue grew, a different source had the best coverage and nine tests
 * failed without any code being wrong (PR #209, issue #210). Tests that pin a
 * source id read this file; only tests about the shipped catalogue itself
 * (licences, validity) may read data/content/.
 */
export function loadFixtureSources(): Source[] {
  const raw = JSON.parse(
    readFileSync(join(process.cwd(), "tests/fixtures/content-es.json"), "utf8"),
  );
  const { sources, errors } = loadSources(raw);
  if (errors.length > 0) throw new Error(`fixture catalogue invalid: ${errors.join("; ")}`);
  return sources.filter((source) => !source.ephemeral);
}
