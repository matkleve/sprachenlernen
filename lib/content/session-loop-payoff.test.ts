/**
 * Contract: docs/specs/feature/content-traceability.md (T-W11)
 */
import { describe, expect, it } from "vitest";

import { computeSessionLoopPayoff } from "@/lib/content/session-loop-payoff";
import type { Source } from "@/lib/content/coverage";
import {
  buildLexicon,
  loadLemmaTable,
  loadProfile,
  parseFrequencyList,
} from "@/lib/lexicon/lexicon";
import { applyReview, newTask, type Grade, type Task } from "@/lib/review/scheduler";
import { isTaskHeld } from "@/lib/progress/vocabulary-snapshot";
import {
  taskFromStateRow,
  taskStatePayloadFromTask,
} from "@/lib/review/task-from-state";
import type { StarterCard } from "@/lib/lexicon/starter-deck";

const RAW_TABLE: Record<string, unknown> = {
  language: "es",
  seedForms: 5,
  seedCoverage: 1,
  verbLemmas: 0,
  verbParadigmsComplete: 0,
  sources: [{ source: "test", licence: "MIT", url: "https://example.invalid" }],
  lemmas: { uno: { noun: "m" }, dos: { noun: "m" }, casa: { noun: "f" } },
  fused: {},
  forms: {
    uno: [["uno", "num", ""]],
    dos: [["dos", "num", ""]],
    casa: [["casa", "noun", "sg"]],
  },
};

const profile = loadProfile({
  code: "es",
  name: "Test",
  script: "latin",
  morphology: "fusional",
  countingUnit: "lemma",
  frequency: {
    source: "s",
    corpus: "c",
    version: "1",
    licence: "MIT",
    unit: "form",
    file: "f",
  },
}).profile!;

const lexicon = buildLexicon(
  profile,
  parseFrequencyList("uno 100\ndos 90\ncasa 80\n"),
  loadLemmaTable(RAW_TABLE, "es").table!,
);

const meaningCards: StarterCard[] = [
  {
    taskId: "es:uno:meaning-recall",
    wordId: "es:uno",
    lemma: "uno",
    front: "uno",
    descriptionKey: "word.es.uno",
    frequencyRank: 1,
  },
  {
    taskId: "es:casa:meaning-recall",
    wordId: "es:casa",
    lemma: "casa",
    front: "casa",
    descriptionKey: "word.es.casa",
    frequencyRank: 2,
  },
];

const fixtureSource: Source = {
  id: "es-fixture",
  languageCode: "es",
  kind: "text",
  title: "Demo",
  origin: "fixture",
  body: "Uno dos casa.",
  addedAt: "2026-08-22T00:00:00.000Z",
};

describe("computeSessionLoopPayoff", () => {
  it("returns none when no lemma became held", () => {
    const tasksByTaskId = {
      "es:uno:meaning-recall": newTask("es:uno:meaning-recall", "es:uno"),
    };
    const payoff = computeSessionLoopPayoff(
      meaningCards,
      tasksByTaskId,
      new Set(["dos"]),
      [{ taskId: "es:uno:meaning-recall", grade: "again", reviewedAtMs: 1 }],
      [fixtureSource],
      lexicon,
    );

    expect(payoff.kind).toBe("none");
  });

  it("names source coverage deltas when a newly held lemma appears in persisted text", () => {
    const tasksByTaskId = {
      "es:uno:meaning-recall": newTask("es:uno:meaning-recall", "es:uno"),
    };
    const heldAtStart = new Set<string>();
    const payoff = computeSessionLoopPayoff(
      meaningCards,
      tasksByTaskId,
      heldAtStart,
      [
        { taskId: "es:uno:meaning-recall", grade: "easy", reviewedAtMs: 1_000 },
        { taskId: "es:uno:meaning-recall", grade: "easy", reviewedAtMs: 2_000 },
        { taskId: "es:uno:meaning-recall", grade: "good", reviewedAtMs: 3_000 },
      ],
      [fixtureSource],
      lexicon,
    );

    expect(payoff.kind).toBe("payoff");
    if (payoff.kind !== "payoff") return;
    expect(payoff.newlyHeldCount).toBe(1);
    expect(payoff.sourceDeltas.length).toBe(1);
    expect(payoff.sourceDeltas[0]?.afterPercent).toBeGreaterThan(
      payoff.sourceDeltas[0]?.beforePercent ?? 0,
    );
    expect(payoff.linkTarget).toBe("content");
  });

  describe("with tasks read from stored rows, as the server action has them", () => {
    const DAY = 86_400_000;
    const start = Date.parse("2026-11-01T09:00:00.000Z");
    const taskId = "es:casa:meaning-recall";
    const answers: { grade: Grade; at: number }[] = [
      { grade: "again", at: start },
      { grade: "good", at: start + 2 * DAY },
      // The session's own answer — the one that makes the word held.
      { grade: "good", at: start + 12 * DAY },
    ];
    const sessionGrades = [{ taskId, grade: answers[2]!.grade, reviewedAtMs: answers[2]!.at }];

    /** The row as stored after the first `count` answers. */
    function storedAfter(count: number): Task {
      let task = newTask(taskId, "es:casa");
      for (const answer of answers.slice(0, count)) {
        task = applyReview(task, answer.grade, answer.at).task;
      }
      return taskFromStateRow({
        taskId,
        wordId: "es:casa",
        ...taskStatePayloadFromTask(task, answers[count - 1]!.grade, undefined, count),
      });
    }

    it("the fixture word is held only once the session's answer is in", () => {
      expect(isTaskHeld(storedAfter(2))).toBe(false);
      expect(isTaskHeld(storedAfter(3))).toBe(true);
    });

    it("reports the word when its answer has already been saved", () => {
      const payoff = computeSessionLoopPayoff(
        meaningCards,
        { [taskId]: storedAfter(3) },
        new Set(),
        sessionGrades,
        [fixtureSource],
        lexicon,
      );

      expect(payoff).toMatchObject({ kind: "payoff", newlyHeldLemmas: ["casa"] });
    });

    it("reports the word when its answer has not reached the server yet", () => {
      const payoff = computeSessionLoopPayoff(
        meaningCards,
        { [taskId]: storedAfter(2) },
        new Set(),
        sessionGrades,
        [fixtureSource],
        lexicon,
      );

      expect(payoff).toMatchObject({ kind: "payoff", newlyHeldLemmas: ["casa"] });
    });

    it("stays quiet about a word that was already held when the session began", () => {
      const payoff = computeSessionLoopPayoff(
        meaningCards,
        { [taskId]: storedAfter(3) },
        new Set(["casa"]),
        sessionGrades,
        [fixtureSource],
        lexicon,
      );

      expect(payoff.kind).toBe("none");
    });
  });
});
