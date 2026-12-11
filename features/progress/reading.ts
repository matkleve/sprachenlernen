import { listTaskStatesForTaskIds } from "@/lib/db/task-state";
import { internalUnexpected, logHandledError, type HandledError } from "@/lib/errors";
import { loadLemmaTable } from "@/lib/lexicon/lexicon";
import type { FormRecallCard } from "@/lib/forms/form-recall-pool";
import { isFormRecallTaskId } from "@/lib/forms/form-recall-pool";
import { readFormMasteryGroups, type FormMasteryGroupRow } from "@/lib/forms/form-mastery-groups";
import { readLevel, type LevelReading } from "@/lib/progress/level-model";
import { createParadigmCompletenessChecker } from "@/lib/forms/paradigm-completeness";
import { newTask, type Task } from "@/lib/review/scheduler";
import { poolForActiveLanguage } from "@/lib/db/learner-pools";
import { tasksByTaskIdForCards } from "@/lib/review/task-from-state";

import esLemmaRaw from "@/data/lemma/es.json";
import itLemmaRaw from "@/data/lemma/it.json";

/**
 * Assembles the progress reading for the signed-in learner. Contract:
 * docs/specs/page/progress.md
 *
 * Lives here rather than in `lib/` because it touches the database, and `lib/`
 * is I/O-free by construction — same split and same reason as
 * features/method-menu/catalogue.ts.
 *
 * It reads history for the **starter deck's** task ids rather than for
 * everything the learner owns, because the deck is the only content that
 * exists. When a second deck ships, this is the line that has to change, and
 * it will be obvious: a card the learner reviewed would stop appearing in the
 * derivation.
 */

export type ProgressOutcome =
  /** Signed in, no language chosen — the page routes to the picker. */
  | { status: "no-language" }
  | { status: "ok"; reading: LevelReading; formMasteryGroups: FormMasteryGroupRow[]; languageCode: string }
  | { status: "error"; error: HandledError };

export async function readProgress(now: number = Date.now()): Promise<ProgressOutcome> {
  // The adapter returns its failures, but it does not promise never to throw:
  // a rejected fetch inside supabase-js, or a missing environment, arrives as
  // an exception and would take the whole route to an unhandled 500 — the
  // "Error: An error occurred" archetype UC-065 exists to stop. Everything
  // below is inside this boundary so the page has exactly two outcomes.
  try {
    return await read(now);
  } catch (cause) {
    return { status: "error", error: fail(cause) };
  }
}

async function read(now: number): Promise<ProgressOutcome> {
  // The language in focus, not every language being learned: UC-025 keeps
  // vocabulary and calibration per language, never pooled, so a figure summed
  // across two languages would be a number about neither.
  const pool = await poolForActiveLanguage();
  if (pool.status === "no-language") return { status: "no-language" };
  if (pool.status === "error") {
    return { status: "error", error: fail(new Error(pool.error)) };
  }

  const cards = pool.cards;
  const statesResult = await listTaskStatesForTaskIds(cards.map((card) => card.taskId));
  if (statesResult.status === "error") {
    // Not an empty reading. A failed read and a learner who has done nothing
    // look the same on this page — "nothing measured" — and only one of them
    // is true, so the failure has to be loud (UC-066).
    return { status: "error", error: fail(new Error(statesResult.error)) };
  }

  const tasksByTaskId = tasksByTaskIdForCards(cards, statesResult.rows);
  const tasks: Task[] = cards.map(
    (card) => tasksByTaskId[card.taskId] ?? newTask(card.taskId, card.wordId),
  );

  const language = pool.languageCodes[0];
  if (!language) {
    return { status: "error", error: fail(new Error("active language missing from pool")) };
  }
  const lemmaTable =
    language === "es"
      ? loadLemmaTable(esLemmaRaw, "es").table
      : language === "it"
        ? loadLemmaTable(itLemmaRaw, "it").table
        : undefined;
  const options = lemmaTable
    ? { isLemmaParadigmIncomplete: createParadigmCompletenessChecker(lemmaTable) }
    : undefined;

  const formCards = cards.filter((card) => isFormRecallTaskId(card.taskId)) as FormRecallCard[];
  const formMasteryGroups = readFormMasteryGroups(formCards, tasks, language);

  return {
    status: "ok",
    reading: readLevel(tasks, now, options),
    formMasteryGroups,
    languageCode: language,
  };
}

function fail(cause: unknown): HandledError {
  const error = internalUnexpected(cause, {
    feature: "progress",
    operation: "load your review history",
  });
  logHandledError(error);
  return error;
}
