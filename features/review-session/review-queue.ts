"use client";

import { appendReviewAction } from "@/features/review-session/actions";
import {
  createIndexedDbReviewQueueStorage,
  createInMemoryReviewQueueStorage,
  createReviewWriteQueue,
  type FlushReviewInput,
  type FlushReviewResult,
  type ReviewWriteQueue,
} from "@/lib/db/review-write-queue";

let queue: ReviewWriteQueue | null = null;

/** How a queued row reaches the server. Exported so tests use the real mapping. */
export async function flushToServer(input: FlushReviewInput): Promise<FlushReviewResult> {
  try {
    const result = await appendReviewAction({
      reviewId: input.reviewId,
      taskId: input.taskId,
      grade: input.grade,
      reviewedAtMs: input.reviewedAtMs,
      latencyMs: input.latencyMs,
      installationId: input.installationId,
    });
    if (result.status === "appended") return { status: "appended" };
    // `refused` must stay `refused`: mapped to `error` it is retried forever.
    return { status: result.status, error: result.error };
  } catch (cause) {
    return { status: "error", error: cause instanceof Error ? cause.message : String(cause) };
  }
}

/** Client singleton for the review write queue. */
export function getReviewQueue(): ReviewWriteQueue {
  if (!queue) {
    let storage;
    try {
      storage =
        typeof indexedDB !== "undefined"
          ? createIndexedDbReviewQueueStorage()
          : createInMemoryReviewQueueStorage();
    } catch {
      storage = createInMemoryReviewQueueStorage();
    }

    queue = createReviewWriteQueue({ storage, flush: flushToServer });
  }
  return queue;
}

/** Tests inject a queue without IndexedDB. */
export function setReviewQueueForTests(next: ReviewWriteQueue | null) {
  queue = next;
}
