import { describe, expect, it } from "vitest";

import {
  AGAIN_REQUEUE_AHEAD,
  requeueAfterGrade,
  requeueInsertIndex,
} from "@/lib/review/review-session-requeue";

describe("requeueInsertIndex", () => {
  it("does not requeue on good or easy", () => {
    expect(requeueInsertIndex(0, 15, "good")).toBeNull();
    expect(requeueInsertIndex(0, 15, "easy")).toBeNull();
  });

  it("sends hard to the end of the queue", () => {
    expect(requeueInsertIndex(3, 15, "hard")).toBe(15);
  });

  it("sends again five positions ahead when room remains", () => {
    expect(requeueInsertIndex(0, 15, "again")).toBe(1 + AGAIN_REQUEUE_AHEAD);
    expect(requeueInsertIndex(2, 15, "again")).toBe(2 + 1 + AGAIN_REQUEUE_AHEAD);
  });

  it("sends again to the end when fewer than five cards remain after the current one", () => {
    expect(requeueInsertIndex(12, 15, "again")).toBe(15);
    expect(requeueInsertIndex(14, 15, "again")).toBe(15);
  });
});

describe("requeueAfterGrade", () => {
  const DAY = 86_400_000;
  const now = Date.parse("2026-12-10T23:55:00.000Z");
  const THRESHOLD = 4;
  const card = (taskId: string, lapses = 0, lastReviewAt?: number) => ({
    taskId,
    lapseState: { lapses, lastReviewAt },
  });
  const ids = (queue: { taskId: string }[]) => queue.map((entry) => entry.taskId);

  it("does not bring back a card whose again suspends it", () => {
    const queue = [card("a", THRESHOLD - 1, now - DAY), card("b"), card("c")];
    expect(requeueAfterGrade(queue, 0, "again", now, THRESHOLD)).toBe(queue);
  });

  it("brings it back when it was already answered today — that again does not count", () => {
    const queue = [card("a", THRESHOLD - 1, now - 3_600_000), card("b")];
    expect(ids(requeueAfterGrade(queue, 0, "again", now, THRESHOLD))).toEqual(["a", "b", "a"]);
  });

  it("a hard first answer clears the count, so the same-day repeat cannot suspend", () => {
    const queue = [card("a", THRESHOLD - 1, now - DAY), card("b")];
    const afterHard = requeueAfterGrade(queue, 0, "hard", now, THRESHOLD);
    expect(ids(afterHard)).toEqual(["a", "b", "a"]);
    expect(afterHard[2]?.lapseState).toEqual({ lapses: 0, lastReviewAt: now });
    expect(requeueAfterGrade(afterHard, 2, "again", now + 60_000, THRESHOLD)).toHaveLength(4);
  });

  it("a run crossing midnight UTC: the repeat is a new day's first answer and can suspend", () => {
    const queue = [card("a", THRESHOLD - 2, now - DAY), card("b")];
    const first = requeueAfterGrade(queue, 0, "again", now, THRESHOLD);
    expect(ids(first)).toEqual(["a", "b", "a"]);
    expect(first[2]?.lapseState?.lapses).toBe(THRESHOLD - 1);

    const afterMidnight = now + 10 * 60_000;
    // Without the carried count the card would come back a third time and its
    // answer would be refused.
    expect(requeueAfterGrade(first, 2, "again", afterMidnight, THRESHOLD)).toBe(first);
  });

  it("stamps the copy with the answer's own time, as the server does", () => {
    // A clock that stepped back: the server stores the earlier time, so the
    // next answer after midnight is a first answer there — and must be here.
    const queue = [card("a", THRESHOLD - 2, now + 10 * 60_000), card("b")];
    const first = requeueAfterGrade(queue, 0, "again", now, THRESHOLD);
    expect(first[2]?.lapseState).toEqual({ lapses: THRESHOLD - 2, lastReviewAt: now });
  });

  it("treats a card without lapse state as never failed", () => {
    const queue: { taskId: string; lapseState?: { lapses: number } }[] = [
      { taskId: "a" },
      { taskId: "b" },
    ];
    expect(ids(requeueAfterGrade(queue, 0, "again", now, THRESHOLD))).toEqual(["a", "b", "a"]);
  });

  it("returns the same queue when nothing is requeued", () => {
    const queue = [card("a"), card("b")];
    expect(requeueAfterGrade(queue, 1, "good", now, THRESHOLD)).toBe(queue);
  });
});
