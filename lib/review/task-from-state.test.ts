import { describe, expect, it } from "vitest";

import { answerCount, isTaskHeld } from "@/lib/progress/vocabulary-snapshot";
import { applyReview, GRADES, newTask, type Grade, type Task } from "@/lib/review/scheduler";
import {
  taskFromStateRow,
  taskStatePayloadFromTask,
  type TaskStateRow,
} from "@/lib/review/task-from-state";

const DAY = 86_400_000;
const START = Date.parse("2026-06-01T09:00:00.000Z");

/** What production does: apply an answer, store the row, read it back. */
function storeAndRead(task: Task, grade: Grade, reviewCount: number): Task {
  const row: TaskStateRow = {
    taskId: task.id,
    wordId: task.wordId,
    ...taskStatePayloadFromTask(task, grade, undefined, reviewCount),
  };
  return taskFromStateRow(row);
}

describe("taskFromStateRow", () => {
  it("keeps a well-known word held after it is read back from storage", () => {
    let task = newTask("es:de:meaning-recall", "es:de");
    let at = START;
    const grades: Grade[] = ["good", "good", "good", "good", "good"];
    grades.forEach((grade, index) => {
      task = applyReview(task, grade, at).task;
      at += (index + 1) * 5 * DAY;
    });
    expect(isTaskHeld(task)).toBe(true);

    const stored = storeAndRead(task, "good", grades.length);

    // Every figure the learner sees is computed from stored rows, not from
    // the full history — so this is the reading that matters.
    expect(isTaskHeld(stored)).toBe(true);
  });

  it("agrees with the full history on held, except after a lone last success", () => {
    // 0.01: a repeat within the same sitting, the commonest shape of all.
    const gaps = [0.01, 1, 6, 25];
    let compared = 0;
    let heldSeen = 0;
    let loneSuccess = 0;

    const walk = (full: Task, stored: Task, at: number, depth: number, count: number) => {
      if (depth > 0) {
        compared += 1;
        const expected = isTaskHeld(full);
        if (expected) heldSeen += 1;
        const grades = full.reviews.map((review) => review.grade);
        const onlyLastSucceeded =
          grades.at(-1) !== "again" && grades.slice(0, -1).every((grade) => grade === "again");
        if (isTaskHeld(stored) && !expected && grades.length >= 2 && onlyLastSucceeded) {
          // The one known difference: a row does not store how many answers
          // succeeded, so a single success after only failures can read as
          // held where the full history says fragile. Never the other way.
          loneSuccess += 1;
        } else if (isTaskHeld(stored) !== expected) {
          throw new Error(
            `held differs after ${full.reviews.map((review) => review.grade).join(",")}: ` +
              `full history says ${expected}`,
          );
        }
      }
      if (depth === 5) return;
      for (const grade of GRADES) {
        for (const gap of gaps) {
          const when = at + gap * DAY;
          const nextFull = applyReview(full, grade, when);
          if (nextFull.illegal) continue;
          // The server applies each answer onto the stored row, as here.
          const nextStored = applyReview(stored, grade, when).task;
          walk(nextFull.task, storeAndRead(nextStored, grade, count + 1), when, depth + 1, count + 1);
        }
      }
    };

    const fresh = newTask("es:de:meaning-recall", "es:de");
    walk(fresh, fresh, START, 0, 0);

    expect(compared).toBeGreaterThan(10_000);
    expect(heldSeen).toBeGreaterThan(100);
    // Rare next to the held readings it sits beside.
    expect(loneSuccess).toBeLessThan(heldSeen / 20);
  });

  it("counts answers applied on top of a stored row", () => {
    let task = newTask("es:de:meaning-recall", "es:de");
    task = applyReview(task, "good", START).task;
    const stored = storeAndRead(task, "good", 1);
    expect(answerCount(stored)).toBe(1);

    // The stand-in is already in the stored figure; each applied answer adds one.
    const once = applyReview(stored, "good", START + DAY).task;
    expect(answerCount(once)).toBe(2);
    expect(answerCount(applyReview(once, "good", START + 9 * DAY).task)).toBe(3);

    expect(answerCount(task)).toBe(1);
    expect(answerCount(newTask("es:que:meaning-recall", "es:que"))).toBe(0);
  });
});
