#!/usr/bin/env node
/**
 * Gate: exercise recipes must not ship hardcoded UI-language copy.
 *
 * Target-language content (Spanish comprehension checks, dictation sentences)
 * lives in content data or QUESTIONS_BY_SOURCE. What the app itself asks the
 * learner goes through messages/ keys — docs/I18N.md.
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
const DIR = "lib/exercise/recipe";
const offenders = [];

for (const file of globSync("*.ts", { cwd: join(ROOT, DIR) })) {
  if (file.endsWith(".test.ts")) continue;
  const text = readFileSync(join(ROOT, DIR, file), "utf8");

  // Offer buttons never did anything (exercise-runner.md); they must not return.
  if (/\boffers:\s*\[\s*"/.test(text)) offenders.push(`${DIR}/${file}: hardcoded offer labels`);
  if (/\bdeclineLabel:\s*"/.test(text)) offenders.push(`${DIR}/${file}: hardcoded declineLabel`);

  if (file === "comprehension-questions.ts") {
    const fallback = text.match(/const FALLBACK_QUESTIONS[\s\S]*?^\];/m)?.[0];
    if (!fallback) {
      offenders.push(`${DIR}/${file}: FALLBACK_QUESTIONS not found — update this gate`);
    } else {
      if (/\bprompt:\s*"/.test(fallback)) {
        offenders.push(`${DIR}/${file}: FALLBACK_QUESTIONS must use promptKey, not a literal`);
      }
      if (/\blabel:\s*"/.test(fallback)) {
        offenders.push(`${DIR}/${file}: FALLBACK_QUESTIONS options must use labelKey`);
      }
    }
  }
}

if (offenders.length > 0) {
  console.error("✗ recipe copy must go through messages/ keys (docs/I18N.md):\n");
  for (const line of offenders) console.error(`  ${line}`);
  process.exit(1);
}
console.log("✓ i18n-recipe-copy: no hardcoded UI copy in exercise recipes");
