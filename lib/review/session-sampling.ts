/**
 * Weighted session card selection. Contract:
 * docs/specs/service/session-sampling.md
 */

import { isFormRecallTaskId } from "@/lib/forms/form-recall-pool";
import { worldMatchFactor, type LearnerWorldId } from "@/lib/learner/learner-world";
import { retrievability, type Grade, type Task } from "@/lib/review/scheduler";
import type { StarterCard } from "@/lib/lexicon/starter-deck";
import { bucketForTask } from "@/lib/progress/vocabulary-snapshot";

export type SamplingReason =
  | "low-recall"
  | "struggled-today"
  | "new-throttled"
  | "form-staging"
  | "frequency"
  | "overdue";

export type SamplingConfig = {
  epsilon: number;
  H0: number;
  tau: number;
  betaFragile: number;
  betaStruggled: number;
  betaFirstGood: number;
  lambdaNewToday: number;
  formStagingK: number;
  /** T-W12 — urgency added per day past `due`. */
  alphaOverdue: number;
  /** T-W12 — days past `due` beyond which the boost stops growing. */
  overdueCapDays: number;
  /** T-W12 — extra weight of the most frequent overdue lemma over the rarest. */
  kappaOverdueFrequency: number;
  /** T-W12 — days over which the frequency boost ramps in (UC-006 break gap). */
  breakGapDays: number;
};

export const DEFAULT_SAMPLING_CONFIG: SamplingConfig = {
  epsilon: 1e-6,
  H0: 50,
  tau: 10,
  betaFragile: 2,
  betaStruggled: 3,
  betaFirstGood: 1,
  lambdaNewToday: 0.2,
  formStagingK: 4,
  alphaOverdue: 0.08,
  overdueCapDays: 30,
  kappaOverdueFrequency: 3,
  breakGapDays: 7,
};

const MS_PER_DAY = 86_400_000;

export type SamplingContext = {
  now: number;
  heldMeaningRecall: number;
  newFirstReviewCountToday: number;
  gradesTodayByTaskId: ReadonlyMap<string, Grade>;
  meaningSuccessCountByWordId: ReadonlyMap<string, number>;
  reviewCountByTaskId: ReadonlyMap<string, number>;
  config?: SamplingConfig;
  rng?: () => number;
  /** Tests only — bypass weighted roll. */
  pickIndex?: (weights: readonly number[]) => number;
  /**
   * T-W12 — per task, where it stands by frequency among the overdue pile.
   * `sampleSession` fills it; absent means no frequency boost.
   */
  overdueRankShareByTaskId?: ReadonlyMap<string, number>;
  /** T-W24 — default `general` keeps worldMatch at 1. */
  activeWorld?: LearnerWorldId;
};

export type WeightedCandidate = {
  card: StarterCard;
  task: Task;
  isNew: boolean;
  weight: number;
  reason: SamplingReason;
};

export type SampleSessionInput = {
  candidates: readonly { card: StarterCard; task: Task; isNew: boolean }[];
  context: SamplingContext;
  sessionLength: number;
};

function logistic(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function phiHeld(held: number, config: SamplingConfig): number {
  return 1 / (1 + Math.exp((held - config.H0) / config.tau));
}

function frequencyFactor(rank: number): number {
  return 1 / Math.max(1, rank);
}

/** Days a reviewed task is past its `due`, capped; 0 for new and not-yet-due. */
function overdueDays(task: Task, isNew: boolean, now: number, config: SamplingConfig): number {
  // `!(due < now)` also covers a NaN due date, which would otherwise turn every
  // weight in the draw into NaN.
  if (isNew || !(task.due < now)) return 0;
  return Math.min((now - task.due) / MS_PER_DAY, config.overdueCapDays);
}

/**
 * Per overdue task, how much of the rest of the overdue pile is rarer: 1 for
 * the most frequent overdue word, 0 for the rarest. Relative to the pile, not
 * to the language — a learner 300 words in and one 3000 words in both get
 * their own most useful words back first.
 *
 * Counted per word, so two overdue siblings of one word do not dilute it. Each
 * other word counts by its own ramp (`min(1, days / breakGapDays)`), and the
 * total is floored at 1: a second card slipping one second past `due` must not
 * quadruple the first one's weight.
 */
export function overdueRankShares(
  candidates: readonly { card: StarterCard; task: Task; isNew: boolean }[],
  now: number,
  config: SamplingConfig = DEFAULT_SAMPLING_CONFIG,
): ReadonlyMap<string, number> {
  // One entry per word: its most overdue task decides how much the word counts.
  const rampByWord = new Map<string, { rank: number; ramp: number }>();
  const overdue: { taskId: string; wordId: string }[] = [];
  for (const entry of candidates) {
    const days = overdueDays(entry.task, entry.isNew, now, config);
    if (days <= 0) continue;
    overdue.push({ taskId: entry.card.taskId, wordId: entry.card.wordId });
    const ramp = Math.min(1, days / config.breakGapDays);
    const known = rampByWord.get(entry.card.wordId);
    if (!known || ramp > known.ramp) {
      rampByWord.set(entry.card.wordId, { rank: entry.card.frequencyRank, ramp });
    }
  }

  const shares = new Map<string, number>();
  if (rampByWord.size < 2) return shares;

  const words = [...rampByWord.entries()].sort((a, b) => a[1].rank - b[1].rank);
  const totalRamp = words.reduce((sum, [, word]) => sum + word.ramp, 0);
  // Walk from the rarest word up, carrying the ramp of strictly rarer words.
  const shareByWord = new Map<string, number>();
  let rarerRamp = 0;
  let index = words.length - 1;
  while (index >= 0) {
    const rank = words[index]?.[1].rank ?? 0;
    let tiedRamp = 0;
    let start = index;
    while (start >= 0 && words[start]?.[1].rank === rank) {
      tiedRamp += words[start]?.[1].ramp ?? 0;
      start -= 1;
    }
    for (let tied = index; tied > start; tied -= 1) {
      const [wordId, word] = words[tied] ?? ["", { rank: 0, ramp: 0 }];
      shareByWord.set(wordId, rarerRamp / Math.max(1, totalRamp - word.ramp));
    }
    rarerRamp += tiedRamp;
    index = start;
  }
  for (const { taskId, wordId } of overdue) shares.set(taskId, shareByWord.get(wordId) ?? 0);
  return shares;
}

/**
 * Break return (T-W12, UC-006): lifts reviewed tasks past their `due`, more for
 * the frequent lemmas of the overdue pile. Always ≥ 1 — the frequency term is a
 * bounded boost, never `1 / rank`, because a raw rank factor pushed overdue
 * words *below* cards that were not due yet (pull request 204).
 */
function overdueFactor(days: number, rankShare: number, config: SamplingConfig): number {
  if (days <= 0) return 1;
  const ramp = Math.min(1, days / config.breakGapDays);
  return (1 + config.alphaOverdue * days) * (1 + config.kappaOverdueFrequency * ramp * rankShare);
}

function struggledToday(taskId: string, context: SamplingContext): boolean {
  const grade = context.gradesTodayByTaskId.get(taskId);
  return grade === "again" || grade === "hard";
}

function firstSuccessFragile(taskId: string, context: SamplingContext): boolean {
  const gradeToday = context.gradesTodayByTaskId.get(taskId);
  if (gradeToday !== "good") return false;
  return (context.reviewCountByTaskId.get(taskId) ?? 0) === 1;
}

function meaningSuccesses(wordId: string, context: SamplingContext): number {
  return context.meaningSuccessCountByWordId.get(wordId) ?? 0;
}

function computeFactors(
  candidate: { card: StarterCard; task: Task; isNew: boolean },
  context: SamplingContext,
  config: SamplingConfig,
): { u: number; o: number; b: number; n: number; f: number; freq: number; world: number } {
  const { task, card, isNew } = candidate;
  const u = Math.max(config.epsilon, 1 - retrievability(task, context.now));
  const o = overdueFactor(
    overdueDays(task, isNew, context.now, config),
    context.overdueRankShareByTaskId?.get(card.taskId) ?? 0,
    config,
  );
  const phi = phiHeld(context.heldMeaningRecall, config);
  const fragile = bucketForTask(task) === "fragile" ? 1 : 0;
  const struggled = struggledToday(card.taskId, context) ? 1 : 0;
  const firstGood = firstSuccessFragile(card.taskId, context) ? 1 : 0;
  const b =
    1
    + phi
      * (config.betaFragile * fragile
        + config.betaStruggled * struggled
        + config.betaFirstGood * firstGood);
  const n = isNew ? Math.exp(-config.lambdaNewToday * context.newFirstReviewCountToday) : 1;

  let f = 1;
  if (isFormRecallTaskId(card.taskId)) {
    const successes = meaningSuccesses(card.wordId, context);
    f = logistic(config.formStagingK * (successes - 1));
  }

  const freq = isNew ? frequencyFactor(card.frequencyRank) : 1;
  const activeWorld = context.activeWorld ?? "general";
  const world = worldMatchFactor(card.worlds, activeWorld);
  return { u, o, b, n, f, freq, world };
}

function dominantReason(factors: ReturnType<typeof computeFactors>): SamplingReason {
  const { u, o, b, n, f, freq } = factors;
  const entries: [SamplingReason, number][] = [
    ["low-recall", u],
    ["struggled-today", b - 1],
    ["new-throttled", 1 - n],
    ["form-staging", 1 - f],
    ["frequency", freq - 1],
    ["overdue", o - 1],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? "low-recall";
}

export function weightCandidate(
  candidate: { card: StarterCard; task: Task; isNew: boolean },
  context: SamplingContext,
): WeightedCandidate {
  const config = context.config ?? DEFAULT_SAMPLING_CONFIG;
  const factors = computeFactors(candidate, context, config);
  const weight = Math.max(
    config.epsilon,
    factors.u * factors.o * factors.b * factors.n * factors.f * factors.freq * factors.world,
  );
  return {
    ...candidate,
    weight,
    reason: dominantReason(factors),
  };
}

/** One candidate per wordId — keeps the highest-weight sibling. */
export function collapseSiblingCandidates(
  candidates: readonly { card: StarterCard; task: Task; isNew: boolean }[],
  context: SamplingContext,
): WeightedCandidate[] {
  const bestByWord = new Map<string, WeightedCandidate>();
  for (const candidate of candidates) {
    const weighted = weightCandidate(candidate, context);
    const existing = bestByWord.get(candidate.card.wordId);
    if (!existing || weighted.weight > existing.weight) {
      bestByWord.set(candidate.card.wordId, weighted);
    }
  }
  return [...bestByWord.values()];
}

function pickWeightedIndex(weights: number[], context: SamplingContext): number {
  if (context.pickIndex) return context.pickIndex(weights);
  const rng = context.rng ?? Math.random;
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return 0;
  let roll = rng() * total;
  for (let index = 0; index < weights.length; index += 1) {
    roll -= weights[index] ?? 0;
    if (roll <= 0) return index;
  }
  return weights.length - 1;
}

export function sampleSession(input: SampleSessionInput): WeightedCandidate[] {
  const { sessionLength } = input;
  const context: SamplingContext = {
    ...input.context,
    overdueRankShareByTaskId:
      input.context.overdueRankShareByTaskId
      ?? overdueRankShares(input.candidates, input.context.now, input.context.config),
  };
  const pool = collapseSiblingCandidates(input.candidates, context);
  const picked: WeightedCandidate[] = [];

  while (picked.length < sessionLength && pool.length > 0) {
    const weights = pool.map((entry) => entry.weight);
    const index = pickWeightedIndex(weights, context);
    const [choice] = pool.splice(index, 1);
    if (choice) picked.push(choice);
  }

  return picked;
}

/** Schedulable pool entry — due or new, not suspended/retired. */
export function isSamplingCandidate(task: Task): "due" | "new" | "skip" {
  if (task.state === "suspended" || task.state === "retired") return "skip";
  if (task.reviews.length === 0) return "new";
  return "due";
}
