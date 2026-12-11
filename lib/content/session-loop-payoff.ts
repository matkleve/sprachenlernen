/**
 * K4 session loop payoff — newly held lemmas and coverage deltas on sources.
 * Contract: docs/specs/feature/content-traceability.md (T-W11)
 */
import { isMeaningRecallTaskId } from "@/lib/forms/form-recall-pool";
import {
  computeCoverage,
  sourceText,
  type Source,
} from "@/lib/content/coverage";
import type { Lexicon } from "@/lib/lexicon/lexicon";
import { applyReview, newTask, type Grade, type Task } from "@/lib/review/scheduler";
import type { StarterCard } from "@/lib/lexicon/starter-deck";
import { isTaskHeld } from "@/lib/progress/vocabulary-snapshot";

export type SessionGrade = {
  taskId: string;
  grade: Grade;
  reviewedAtMs: number;
};

export type SourceCoverageDelta = {
  id: string;
  title: string;
  beforePercent: number;
  afterPercent: number;
};

export type SessionLoopPayoff =
  | { kind: "none" }
  | {
      kind: "payoff";
      newlyHeldCount: number;
      newlyHeldLemmas: readonly string[];
      sourceDeltas: readonly SourceCoverageDelta[];
      linkTarget: "words" | "content";
    };

export function computeSessionLoopPayoff(
  meaningCards: readonly StarterCard[],
  tasksByTaskId: Record<string, Task>,
  heldLemmasAtStart: ReadonlySet<string>,
  sessionGrades: readonly SessionGrade[],
  sources: readonly Source[],
  lexicon: Lexicon,
): SessionLoopPayoff {
  const tasks = new Map(
    meaningCards.map((card) => [
      card.taskId,
      tasksByTaskId[card.taskId] ?? newTask(card.taskId, card.wordId),
    ]),
  );
  const newlyHeldLemmas = new Set<string>();
  const gradedTaskIds = new Set<string>();

  // `tasksByTaskId` is read after the session, while its answers are still
  // being saved — so a task may already include them, or not yet. Apply only
  // the answers the task has not seen, then ask one question: held now, and
  // not held when the session began? Comparing held before and after each
  // answer instead is wrong for a task that already includes it.
  const sortedGrades = [...sessionGrades].sort((a, b) => a.reviewedAtMs - b.reviewedAtMs);
  for (const review of sortedGrades) {
    if (!isMeaningRecallTaskId(review.taskId)) continue;
    const task = tasks.get(review.taskId);
    if (!task) continue;
    gradedTaskIds.add(review.taskId);

    const alreadySaved =
      task.lastReviewAt !== undefined && review.reviewedAtMs <= task.lastReviewAt;
    if (alreadySaved) continue;
    const result = applyReview(task, review.grade, review.reviewedAtMs);
    if (!result.illegal) tasks.set(review.taskId, result.task);
  }

  for (const card of meaningCards) {
    if (!gradedTaskIds.has(card.taskId)) continue;
    if (heldLemmasAtStart.has(card.lemma)) continue;
    const task = tasks.get(card.taskId);
    if (task && isTaskHeld(task)) newlyHeldLemmas.add(card.lemma);
  }

  if (newlyHeldLemmas.size === 0) return { kind: "none" };

  const heldAfter = new Set(heldLemmasAtStart);
  for (const lemma of newlyHeldLemmas) heldAfter.add(lemma);

  const sourceDeltas: SourceCoverageDelta[] = [];
  for (const source of sources) {
    if (source.ephemeral) continue;
    const text = sourceText(source);
    if (!text.trim()) continue;

    const before = computeCoverage(text, lexicon, heldLemmasAtStart);
    const after = computeCoverage(text, lexicon, heldAfter);
    if (after.coveragePercent > before.coveragePercent) {
      sourceDeltas.push({
        id: source.id,
        title: source.title,
        beforePercent: before.coveragePercent,
        afterPercent: after.coveragePercent,
      });
    }
  }

  return {
    kind: "payoff",
    newlyHeldCount: newlyHeldLemmas.size,
    newlyHeldLemmas: [...newlyHeldLemmas].sort(),
    sourceDeltas,
    linkTarget: sourceDeltas.length > 0 ? "content" : "words",
  };
}
