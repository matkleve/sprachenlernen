/**
 * Same-session requeue after a grade. Contract:
 * docs/adr/0012-ux-decisions-requeue-i18n-leech-nav.md (decision 13),
 * UC-071.
 *
 * Framework-free — consumed by the review-session client hook.
 */

import { DEFAULT_CONFIG, lapsesAfter, type Grade } from "@/lib/review/scheduler";

/** How many distinct cards to show before an `again` repeat, when possible. */
export const AGAIN_REQUEUE_AHEAD = 5;

/**
 * Where to splice a copy of the current card back into the queue after a poor
 * grade, or `null` when the card is done for this run.
 *
 * `sessionIndex` is the index just graded; insertion is into the queue *before*
 * the hook advances to `sessionIndex + 1`.
 */
export function requeueInsertIndex(
  sessionIndex: number,
  queueLength: number,
  grade: Grade,
): number | null {
  if (grade === "good" || grade === "easy") return null;
  if (grade === "hard") return queueLength;
  // again — five other cards before the repeat, when the queue is long enough
  const insertAt = sessionIndex + 1 + AGAIN_REQUEUE_AHEAD;
  return insertAt >= queueLength ? queueLength : insertAt;
}

/** What the session needs to apply the leech rule itself — UC-013. */
export type CardLapseState = {
  lapses: number;
  /** Epoch ms of the task's last answer; absent when never reviewed. */
  lastReviewAt?: number;
};

/**
 * The queue after grading the card at `sessionIndex` at time `now`.
 *
 * A card whose answer just suspended its task is not brought back: the server
 * refuses every later grade for it (UC-013), so a repeat would be a question
 * whose answer cannot be saved.
 *
 * Decided at grade time, with the scheduler's own rule, not once when the
 * session is built: a run can cross midnight UTC, and then the repeat is a
 * new day's first answer and can suspend after all. The requeued copy carries
 * the updated count for exactly that case.
 */
export function requeueAfterGrade<C extends { lapseState?: CardLapseState }>(
  queue: C[],
  sessionIndex: number,
  grade: Grade,
  now: number,
  lapseThreshold: number = DEFAULT_CONFIG.lapseThreshold,
): C[] {
  const card = queue[sessionIndex];
  if (!card) return queue;

  const before = card.lapseState ?? { lapses: 0 };
  const lapses = lapsesAfter(before.lapses, before.lastReviewAt, grade, now);
  if (grade === "again" && lapses >= lapseThreshold) return queue;

  const insertAt = requeueInsertIndex(sessionIndex, queue.length, grade);
  if (insertAt === null) return queue;

  return [
    ...queue.slice(0, insertAt),
    {
      ...card,
      // `now`, not the later of the two: the server stores each answer's own
      // time as the task's last review, even one dated earlier, and the two
      // must agree on which day the next answer falls in.
      lapseState: { lapses, lastReviewAt: now },
    },
    ...queue.slice(insertAt),
  ];
}
