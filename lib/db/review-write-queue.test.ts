import { describe, expect, it, vi } from "vitest";

import {
  createInMemoryReviewQueueStorage,
  createReviewWriteQueue,
  type FlushReviewInput,
} from "@/lib/db/review-write-queue";

const baseInput: FlushReviewInput = {
  reviewId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  taskId: "task-1",
  grade: "good",
  reviewedAtMs: Date.parse("2026-08-10T12:00:00.000Z"),
  latencyMs: 400,
  installationId: "11111111-1111-4111-8111-111111111111",
};

describe("review-write-queue", () => {
  it("drops a row the server refuses for good and never retries it", async () => {
    vi.useFakeTimers();
    try {
      const flush = vi.fn().mockResolvedValue({ status: "refused", error: "task is suspended" });
      const storage = createInMemoryReviewQueueStorage();
      const queue = createReviewWriteQueue({ storage, flush });

      await queue.enqueue(baseInput);

      expect(await storage.list()).toEqual([]);
      expect(queue.getState()).toMatchObject({ pending: 0, failed: 0, lastError: null });
      // No retry is ever scheduled for it.
      await vi.advanceTimersByTimeAsync(60_000);
      expect(flush).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not let a later answer overtake a failed earlier one for the same task", async () => {
    const later = {
      ...baseInput,
      reviewId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      grade: "again" as const,
    };
    const other = {
      ...baseInput,
      reviewId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      taskId: "task-2",
    };
    const flush = vi
      .fn()
      .mockResolvedValueOnce({ status: "error", error: "offline" })
      .mockResolvedValue({ status: "appended" });
    const storage = createInMemoryReviewQueueStorage();
    const now = Date.now();
    await storage.put({ ...baseInput, queuedAt: now, attempts: 0, state: "pending" });
    await storage.put({ ...later, queuedAt: now + 1, attempts: 0, state: "pending" });
    await storage.put({ ...other, queuedAt: now + 2, attempts: 0, state: "pending" });
    const queue = createReviewWriteQueue({ storage, flush });

    await queue.flushAll();

    // task-1's second answer waited; task-2 was not held up.
    expect(flush.mock.calls.map(([input]) => input.reviewId)).toEqual([
      baseInput.reviewId,
      other.reviewId,
    ]);
    expect((await storage.list()).map((row) => row.reviewId)).toEqual([
      baseInput.reviewId,
      later.reviewId,
    ]);

    await queue.retryFailed();

    expect(flush.mock.calls.map(([input]) => input.reviewId).slice(2)).toEqual([
      baseInput.reviewId,
      later.reviewId,
    ]);
    expect(await storage.list()).toEqual([]);
  });

  it("keeps flushing the rows behind a refused one", async () => {
    const flush = vi
      .fn()
      .mockResolvedValueOnce({ status: "refused", error: "task is suspended" })
      .mockResolvedValueOnce({ status: "appended" });
    const storage = createInMemoryReviewQueueStorage();
    const now = Date.now();
    await storage.put({ ...baseInput, queuedAt: now, attempts: 0, state: "pending" });
    await storage.put({
      ...baseInput,
      reviewId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      taskId: "task-2",
      queuedAt: now + 1,
      attempts: 0,
      state: "pending",
    });
    const queue = createReviewWriteQueue({ storage, flush });

    await queue.flushAll();

    expect(flush).toHaveBeenCalledTimes(2);
    expect(await storage.list()).toEqual([]);
  });

  it("flushes a queued row and clears it on success", async () => {
    const flush = vi.fn().mockResolvedValue({ status: "appended" });
    const queue = createReviewWriteQueue({
      storage: createInMemoryReviewQueueStorage(),
      flush,
    });

    await queue.enqueue(baseInput);
    await queue.flushAll();

    expect(flush).toHaveBeenCalledWith(baseInput);
    expect(queue.getState().pending).toBe(0);
  });

  it("keeps a failed row for retry", async () => {
    const flush = vi
      .fn()
      .mockResolvedValueOnce({ status: "error", error: "offline" })
      .mockResolvedValueOnce({ status: "appended" });

    const queue = createReviewWriteQueue({
      storage: createInMemoryReviewQueueStorage(),
      flush,
    });

    await queue.enqueue(baseInput);
    expect(queue.getState().failed).toBe(1);

    await queue.retryFailed();
    expect(queue.getState().pending).toBe(0);
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it("surfaces review/flush-failed copy only after retries are exhausted", async () => {
    const flush = vi.fn().mockResolvedValue({ status: "error", error: "offline" });
    const queue = createReviewWriteQueue({
      storage: createInMemoryReviewQueueStorage(),
      flush,
    });

    await queue.enqueue(baseInput);
    expect(queue.getState().lastError).toBeNull();

    for (let attempt = 0; attempt < 3; attempt++) {
      await queue.flushAll();
      expect(queue.getState().lastError).toBeNull();
    }

    await queue.flushAll();
    expect(queue.getState().lastError).toBe("Your grade could not be saved.");
  });

  it("resets attempt count on scheduled retry", async () => {
    const flush = vi.fn().mockResolvedValue({ status: "error", error: "offline" });
    const queue = createReviewWriteQueue({
      storage: createInMemoryReviewQueueStorage(),
      flush,
    });

    await queue.enqueue(baseInput);
    for (let attempt = 0; attempt < 3; attempt++) {
      await queue.flushAll();
    }
    await queue.flushAll();
    expect(queue.getState().lastError).toBe("Your grade could not be saved.");

    vi.mocked(flush).mockResolvedValue({ status: "appended" });
    await queue.retryFailed();
    expect(queue.getState().lastError).toBeNull();
    expect(queue.getState().pending).toBe(0);
  });

  it("notifies subscribers when pending count changes", async () => {
    const listener = vi.fn();
    const flush = vi.fn().mockResolvedValue({ status: "appended" });
    const queue = createReviewWriteQueue({
      storage: createInMemoryReviewQueueStorage(),
      flush,
    });

    queue.subscribe(listener);
    await queue.enqueue(baseInput);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ pending: 1 }));

    await queue.flushAll();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ pending: 0 }));
  });
});
