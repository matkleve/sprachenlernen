import { describe, expect, it } from "vitest";

import { emptySamplingContext } from "@/lib/review/sampling-context";
import { loadSpanishMeaningRecallDeck } from "@/lib/lexicon/starter-deck";
import { buildSession, DEFAULT_SESSION_LENGTH, sessionLengthForBudgetMinutes } from "@/lib/review/session-builder";
import { applyReview, DEFAULT_CONFIG, newTask } from "@/lib/review/scheduler";

const pool = loadSpanishMeaningRecallDeck();
const cards = pool.status === "ok" ? pool.deck.cards : [];

/** Deterministic tests — always pick the heaviest remaining candidate. */
function testSampling(now = Date.now()) {
  return emptySamplingContext(now);
}

describe("session-builder", () => {
  it("hands each card the lapse state the session needs for the leech rule", () => {
    const DAY = 86_400_000;
    const start = Date.parse("2026-12-01T10:00:00.000Z");
    const failing = cards[0]!;
    const fresh = cards[1]!;
    let leech = newTask(failing.taskId, failing.wordId);
    for (let day = 0; day < DEFAULT_CONFIG.lapseThreshold - 1; day += 1) {
      leech = applyReview(leech, "again", start + day * DAY).task;
    }
    const now = start + DEFAULT_CONFIG.lapseThreshold * DAY;

    const session = buildSession([failing, fresh], { [leech.id]: leech }, now, 2, {
      sampling: testSampling(now),
    });

    expect(session.find((card) => card.taskId === leech.id)?.lapseState).toEqual({
      lapses: DEFAULT_CONFIG.lapseThreshold - 1,
      lastReviewAt: leech.lastReviewAt,
    });
    expect(session.find((card) => card.taskId === fresh.taskId)?.lapseState).toEqual({
      lapses: 0,
      lastReviewAt: undefined,
    });
  });

  it("returns 15 cards in frequency order with no history", () => {
    const session = buildSession(cards, {}, Date.now(), DEFAULT_SESSION_LENGTH, {
      sampling: testSampling(),
    });
    expect(session).toHaveLength(DEFAULT_SESSION_LENGTH);
    expect(session[0]?.lemma).toBe("el");
    expect(session[14]?.frequencyRank).toBe(15);
    expect(session[0]?.position).toBe(1);
    expect(session[0]?.total).toBe(DEFAULT_SESSION_LENGTH);
  });

  it("scales session length from budget minutes", () => {
    const budgetMinutes = 10;
    const length = sessionLengthForBudgetMinutes(budgetMinutes);
    const session = buildSession(cards, {}, Date.now(), length, { sampling: testSampling() });
    expect(session).toHaveLength(length);
    expect(session[0]?.total).toBe(length);
  });

  it("prioritises due tasks before new ones", () => {
    const dueCard = cards[0]!;
    const freshCard = { ...cards[1]!, frequencyRank: 500 };
    const reviewedAt = Date.now() - 14 * 86_400_000;
    let task = newTask(dueCard.taskId, dueCard.wordId);
    task = applyReview(task, "good", reviewedAt).task;
    task = applyReview(task, "good", reviewedAt + 86_400_000).task;
    const now = task.due + 1;

    const session = buildSession(
      [freshCard, dueCard],
      { [dueCard.taskId]: task },
      now,
      DEFAULT_SESSION_LENGTH,
      { sampling: testSampling(now) },
    );
    expect(session[0]?.taskId).toBe(dueCard.taskId);
  });

  it("returns every card when the pool is smaller than the session length", () => {
    const tiny = cards.slice(0, 10);
    const session = buildSession(tiny, {}, Date.now(), DEFAULT_SESSION_LENGTH, {
      sampling: testSampling(),
    });
    expect(session).toHaveLength(10);
  });

  it("includes at most one task per word when siblings are both due (AC-10)", () => {
    const meaning = cards.find((card) => card.lemma === "hablar" && card.taskId.endsWith(":meaning-recall"));
    expect(meaning).toBeDefined();
    if (!meaning) return;

    const form: typeof meaning = {
      ...meaning,
      taskId: "es:hablar:hablo:form-recall",
      front: "to speak",
      back: "hablo",
      paradigmCell: "ind.pres.1sg",
    };

    const reviewedAt = Date.now() - 14 * 86_400_000;
    const makeDue = (taskId: string, wordId: string) => {
      let task = newTask(taskId, wordId);
      task = applyReview(task, "good", reviewedAt).task;
      task = applyReview(task, "good", reviewedAt + 86_400_000).task;
      return task;
    };

    const now = Date.now();
    const session = buildSession(
      [meaning, form],
      {
        [meaning.taskId]: makeDue(meaning.taskId, meaning.wordId),
        [form.taskId]: makeDue(form.taskId, form.wordId),
      },
      now,
      DEFAULT_SESSION_LENGTH,
      { sampling: testSampling(now) },
    );

    const wordIds = session.map((card) => card.wordId);
    expect(new Set(wordIds).size).toBe(wordIds.length);
    expect(session).toHaveLength(1);
  });

  it("returns only form-recall cards when deck=form", () => {
    const meaning = cards.find((card) => card.lemma === "hablar" && card.taskId.endsWith(":meaning-recall"));
    expect(meaning).toBeDefined();
    if (!meaning) return;

    const form = {
      ...meaning,
      taskId: "es:hablar:habla:form-recall",
      back: "habla",
      paradigmCell: "ind.pres.3sg",
    };

    const session = buildSession([meaning, form], {}, Date.now(), DEFAULT_SESSION_LENGTH, {
      deck: "form",
      sampling: testSampling(),
    });
    expect(session.every((card) => card.taskId.endsWith(":form-recall"))).toBe(true);
  });

  it("returns only meaning-recall cards when deck=meaning", () => {
    const meaning = cards[0]!;
    const form = {
      ...meaning,
      taskId: "es:hablar:habla:form-recall",
      back: "habla",
      paradigmCell: "ind.pres.3sg",
    };

    const session = buildSession([meaning, form], {}, Date.now(), DEFAULT_SESSION_LENGTH, {
      deck: "meaning",
      sampling: testSampling(),
    });
    expect(session.every((card) => card.taskId.endsWith(":meaning-recall"))).toBe(true);
  });

  it("prioritises gap-set lemmas among new cards", () => {
    const priority = new Set([cards[5]!.lemma, cards[6]!.lemma]);
    const session = buildSession(cards.slice(0, 20), {}, Date.now(), 5, {
      priorityLemmas: priority,
      sampling: testSampling(),
    });
    expect(priority.has(session[0]!.lemma)).toBe(true);
  });
});
