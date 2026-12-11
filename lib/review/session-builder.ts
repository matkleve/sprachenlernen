/**
 * Session queue builder. Contract: docs/specs/service/session-builder.md
 */

import { isFormRecallTaskId, isMeaningRecallTaskId } from "@/lib/forms/form-recall-pool";
import { cardCountForBudgetMinutes } from "@/lib/exercise/recipe/budget";
import type { ReviewDeck } from "@/lib/review/review-deck";
import {
  isSamplingCandidate,
  overdueRankShares,
  sampleSession,
  type SamplingContext,
  type SamplingReason,
} from "@/lib/review/session-sampling";
import type { StarterCard } from "@/lib/lexicon/starter-deck";
import { newTask, type Task } from "@/lib/review/scheduler";
import type { CardLapseState } from "@/lib/review/review-session-requeue";
import type { FormCellExplanationData } from "@/lib/forms/form-cell-explanation";

export type ExampleSentenceOnCard = {
  id: string;
  text: string;
  translation: string;
};

export type SessionCard = StarterCard & {
  position: number;
  total: number;
  /** Populated on form-recall cards when a rule exists — UC-022 / T-W21. */
  formExplanation?: FormCellExplanationData;
  /** Dominant sampling factor — UC-005 / T-W22. */
  samplingReason?: SamplingReason;
  /** Example sentence on the card back — UC-076 / T-W25. */
  exampleSentence?: ExampleSentenceOnCard;
  /**
   * Lets the session tell when an answer suspends the task (UC-013), so it
   * does not requeue the card — see `requeueAfterGrade`. A snapshot from build
   * time; the server stays the authority and refuses a grade for a suspended
   * task.
   */
  lapseState?: CardLapseState;
};

export const DEFAULT_SESSION_LENGTH = 15;

export function sessionLengthForBudgetMinutes(budgetMinutes: number): number {
  return cardCountForBudgetMinutes(budgetMinutes);
}

type BuildSessionOptions = {
  priorityLemmas?: ReadonlySet<string>;
  deck?: ReviewDeck;
  sampling: SamplingContext;
};

function poolForDeck(pool: StarterCard[], deck: ReviewDeck): StarterCard[] {
  if (deck === "form") {
    return pool.filter((card) => isFormRecallTaskId(card.taskId));
  }
  if (deck === "meaning") {
    return pool.filter((card) => isMeaningRecallTaskId(card.taskId));
  }
  return pool;
}

export function buildSession(
  pool: StarterCard[],
  tasksByTaskId: Record<string, Task>,
  now: number,
  sessionLength: number = DEFAULT_SESSION_LENGTH,
  options: BuildSessionOptions,
): SessionCard[] {
  const deck = options.deck ?? "mixed";
  const filteredPool = poolForDeck(pool, deck);
  const candidates: { card: StarterCard; task: Task; isNew: boolean }[] = [];

  for (const card of filteredPool) {
    const task = tasksByTaskId[card.taskId] ?? newTask(card.taskId, card.wordId);
    const bucket = isSamplingCandidate(task);
    if (bucket === "skip") continue;
    candidates.push({ card, task, isNew: bucket === "new" });
  }

  const samplingContext: SamplingContext = {
    ...options.sampling,
    now,
    rng: options.sampling.rng,
    // Once, for the whole pile: the priority draw below must weigh every task
    // exactly as the main draw does, or sibling collapse can keep a different
    // task of the same word in each and the word shows up twice.
    overdueRankShareByTaskId: overdueRankShares(candidates, now, options.sampling.config),
  };

  let picked = sampleSession({
    candidates,
    context: samplingContext,
    sessionLength,
  });

  if (options.priorityLemmas && options.priorityLemmas.size > 0) {
    const priority = options.priorityLemmas;
    const priorityCandidates = candidates.filter((entry) => priority.has(entry.card.lemma));
    if (priorityCandidates.length > 0) {
      const forced = sampleSession({
        candidates: priorityCandidates,
        context: samplingContext,
        sessionLength: Math.min(sessionLength, priorityCandidates.length),
      });
      // By word, not by task: at most one task per word in a session.
      const forcedWords = new Set(forced.map((entry) => entry.card.wordId));
      picked = [
        ...forced,
        ...picked.filter((entry) => !forcedWords.has(entry.card.wordId)),
      ].slice(0, sessionLength);
    }
  }

  const total = picked.length;

  return picked.map((entry, index) => ({
    taskId: entry.card.taskId,
    wordId: entry.card.wordId,
    lemma: entry.card.lemma,
    front: entry.card.front,
    descriptionKey: entry.card.descriptionKey,
    back: entry.card.back ?? "",
    frequencyRank: entry.card.frequencyRank,
    paradigmCell: entry.card.paradigmCell,
    position: index + 1,
    total,
    samplingReason: entry.reason,
    lapseState: { lapses: entry.task.lapses, lastReviewAt: entry.task.lastReviewAt },
  }));
}
