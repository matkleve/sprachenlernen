/**
 * Vocabulary snapshot derivation. Contract:
 * docs/specs/service/vocabulary-snapshot.md
 *
 * Framework-free: rebuilt Tasks from the starter deck and review history.
 */

import type { StarterCard } from "@/lib/lexicon/starter-deck";
import { DEFAULT_CONFIG, newTask, type Config, type Review, type Task } from "@/lib/review/scheduler";

const DAY_MS = 86_400_000;
export const HORIZON_DAYS = 30;

export type VocabularyBucket = "held" | "fragile" | "new";

export type VocabularyCounts = {
  held: number;
  fragile: number;
  new: number;
};

export type HorizonBin = {
  /** 0 = today */
  dayOffset: number;
  count: number;
};

export type AtlasPoint = {
  lemma: string;
  taskId: string;
  frequencyRank: number;
  stability: number | null;
  bucket: VocabularyBucket;
  /** Held tasks at or above matureStabilityThreshold — atlas display tier only. */
  mature: boolean;
  taskState: Task["state"];
  due: number;
  lastGrade: Task["reviews"][number]["grade"] | null;
  reviewCount: number;
};

export type VocabularySnapshot = {
  counts: VocabularyCounts;
  horizon: readonly HorizonBin[];
  atlas: readonly AtlasPoint[];
};

const SUCCESS_GRADES: ReadonlySet<Review["grade"]> = new Set(["hard", "good", "easy"]);

/**
 * Held means stable enough to count as known — not merely graduated from the
 * learning phase. Graduation (~1 day) and held (~7 days) answer different
 * questions; conflating them let one `good` buy a held count (calibration
 * 2026-08-12).
 */
export function isTaskHeld(task: Task, config: Config = DEFAULT_CONFIG): boolean {
  if (task.reviews.length === 0) return false;
  if (task.state !== "review") return false;

  const stability = task.stability ?? 0;
  if (stability < config.heldStabilityThreshold) return false;

  const last = task.reviews[task.reviews.length - 1];
  if (!last || last.grade === "again") return false;

  if (task.storedAnswerCount !== undefined) {
    // Read from a stored row: `reviews` is one stand-in plus anything applied
    // since, so successes cannot be counted; two answers stand in for two
    // successes. With the last answer a success, `review` state and stability
    // at the held threshold, that differs from the full-history rule only
    // after one success that followed nothing but failures
    // (`task-from-state.test.ts` walks every sequence). Exact once the row
    // stores a success count — see the SPEC GAP in vocabulary-snapshot.md § Held.
    return answerCount(task) >= 2;
  }

  const successes = task.reviews.filter((review) => SUCCESS_GRADES.has(review.grade)).length;
  return successes >= 2;
}

/** How many answers a task has had, whether rebuilt from the log or read from a row. */
export function answerCount(task: Task): number {
  if (task.storedAnswerCount === undefined) return task.reviews.length;
  // The stand-in review is already counted in the stored figure.
  return task.storedAnswerCount + Math.max(0, task.reviews.length - 1);
}

export function isTaskMature(task: Task, config: Config = DEFAULT_CONFIG): boolean {
  if (!isTaskHeld(task, config)) return false;
  return (task.stability ?? 0) >= config.matureStabilityThreshold;
}

export function bucketForTask(task: Task, config: Config = DEFAULT_CONFIG): VocabularyBucket {
  if (task.reviews.length === 0) return "new";
  if (isTaskHeld(task, config)) return "held";
  return "fragile";
}

export function buildVocabularySnapshot(
  cards: readonly StarterCard[],
  tasksByTaskId: Record<string, Task>,
  now: number,
  config: Config = DEFAULT_CONFIG,
): VocabularySnapshot {
  const counts: VocabularyCounts = { held: 0, fragile: 0, new: 0 };
  const horizon: HorizonBin[] = Array.from({ length: HORIZON_DAYS }, (_, dayOffset) => ({
    dayOffset,
    count: 0,
  }));
  const atlas: AtlasPoint[] = [];

  for (const card of cards) {
    const task = tasksByTaskId[card.taskId] ?? newTask(card.taskId, card.wordId);
    if (task.state === "suspended" || task.state === "retired") continue;

    const bucket = bucketForTask(task, config);
    counts[bucket] += 1;

    atlas.push({
      lemma: card.lemma,
      taskId: card.taskId,
      frequencyRank: card.frequencyRank,
      stability: task.stability ?? null,
      bucket,
      mature: isTaskMature(task, config),
      taskState: task.state,
      due: task.due,
      lastGrade: task.reviews[task.reviews.length - 1]?.grade ?? null,
      reviewCount: answerCount(task),
    });

    if (task.reviews.length > 0) {
      const dayOffset = Math.floor((task.due - now) / DAY_MS);
      if (dayOffset >= 0 && dayOffset < HORIZON_DAYS) {
        const bin = horizon[dayOffset];
        if (bin) bin.count += 1;
      }
    }
  }

  atlas.sort((a, b) => a.frequencyRank - b.frequencyRank);

  return { counts, horizon, atlas };
}
