/**
 * Cross-cutting error contract. docs/specs/service/errors.md
 *
 * Every handled failure gets two audiences: copy the user can act on, and detail
 * an agent or developer can grep. Raw `throw new Error("…")` in features is a
 * bug once this module exists.
 */

import { reportHandledError } from "@/lib/platform/error-telemetry";

export const ERROR_CODES = [
  "auth/invalid-credentials",
  "auth/confirmation-missing",
  "auth/confirmation-failed",
  "catalogue/load-failed",
  "network/offline",
  "render/boundary",
  "config/missing-env",
  "internal/unexpected",
  "database/schema-mismatch",
  "database/not-signed-in",
  "session/build-failed",
  "review/flush-failed",
  "review/refused",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ErrorContext = {
  feature?: string;
  operation?: string;
  [key: string]: string | number | boolean | undefined;
};

export type HandledError = {
  code: ErrorCode;
  userMessage: string;
  nextStep?: string;
  referenceId: string;
  developerMessage: string;
  context?: ErrorContext;
};

/** What ErrorCallout and other UI may receive — never developer fields. */
export type UserFacingError = Pick<HandledError, "userMessage" | "nextStep" | "referenceId">;

const BANNED_USER_MESSAGES = [
  /^an error occurred\.?$/i,
  /^something went wrong\.?$/i,
  /^error:?$/i,
] as const;

let referenceIdFactory: () => string = () => crypto.randomUUID().replace(/-/g, "").slice(0, 8);

/** Tests pin ids; production uses crypto. */
export function setReferenceIdFactory(factory: () => string): void {
  referenceIdFactory = factory;
}

export function createReferenceId(): string {
  return referenceIdFactory();
}

export function assertUserMessage(message: string): void {
  const trimmed = message.trim();
  for (const pattern of BANNED_USER_MESSAGES) {
    if (pattern.test(trimmed)) {
      throw new Error(`Banned user-facing error message: "${message}"`);
    }
  }
}

export function toUserFacing(error: HandledError): UserFacingError {
  return {
    userMessage: error.userMessage,
    nextStep: error.nextStep,
    referenceId: error.referenceId,
  };
}

export function logHandledError(error: HandledError, requestId?: string | null): void {
  console.error(
    JSON.stringify({
      code: error.code,
      referenceId: error.referenceId,
      ...(requestId ? { requestId } : {}),
      context: error.context,
      developerMessage: error.developerMessage,
    }),
  );
  reportHandledError(error, { requestId });
}

/** Server-only: reads `x-request-id` from the current request when available. */
export async function logHandledErrorFromRequest(error: HandledError): Promise<void> {
  let requestId: string | null = null;
  try {
    const { headers } = await import("next/headers");
    requestId = (await headers()).get("x-request-id");
  } catch {
    // Not in a request context (tests, scripts).
  }
  logHandledError(error, requestId);
}

type BuildInput = {
  code: ErrorCode;
  userMessage: string;
  developerMessage: string;
  nextStep?: string;
  context?: ErrorContext;
  referenceId?: string;
};

function build(input: BuildInput): HandledError {
  assertUserMessage(input.userMessage);
  return {
    code: input.code,
    userMessage: input.userMessage,
    nextStep: input.nextStep,
    referenceId: input.referenceId ?? createReferenceId(),
    developerMessage: input.developerMessage,
    context: input.context,
  };
}

export function internalUnexpected(
  cause: unknown,
  context: ErrorContext,
): HandledError {
  const operation = context.operation ?? "complete that action";
  const developerMessage =
    cause instanceof Error ? (cause.stack ?? cause.message) : String(cause);
  return build({
    code: "internal/unexpected",
    userMessage: `Could not ${operation}.`,
    developerMessage,
    nextStep: "Try again in a moment. If it keeps failing, note the reference below.",
    context,
  });
}

export function catalogueLoadFailed(details: string[], context?: ErrorContext): HandledError {
  return build({
    code: "catalogue/load-failed",
    userMessage: "Could not load the method catalogue.",
    developerMessage: details.join("; "),
    nextStep: "Refresh the page. If this keeps happening, note the reference below.",
    context: { feature: "method-menu", operation: "load the method catalogue", ...context },
  });
}

const AUTH_MESSAGE_MAP: Record<string, { code: ErrorCode; userMessage: string; nextStep?: string }> =
  {
    "Invalid login credentials": {
      code: "auth/invalid-credentials",
      userMessage: "The email or password is not correct.",
      nextStep: "Check what you typed, or create an account if you do not have one yet.",
    },
  };

export function fromAuthError(
  upstreamMessage: string,
  context: ErrorContext,
): HandledError {
  const mapped = AUTH_MESSAGE_MAP[upstreamMessage];
  if (mapped) {
    return build({
      ...mapped,
      developerMessage: upstreamMessage,
      context: { feature: "auth", ...context },
    });
  }
  return build({
    code: "internal/unexpected",
    userMessage: `Could not ${context.operation ?? "sign you in"}.`,
    developerMessage: upstreamMessage,
    nextStep: "Try again. If it keeps failing, note the reference below.",
    context: { feature: "auth", ...context },
  });
}

export function authConfirmationMissing(): HandledError {
  return build({
    code: "auth/confirmation-missing",
    userMessage: "The confirmation link is incomplete.",
    developerMessage: "GET /auth/callback without code query parameter",
    nextStep: "Open the full link from your email, or sign in if you already confirmed.",
    context: { feature: "auth", operation: "confirm your email" },
  });
}

export function authConfirmationFailed(upstreamMessage: string): HandledError {
  return build({
    code: "auth/confirmation-failed",
    userMessage: "Could not confirm your email.",
    developerMessage: upstreamMessage,
    nextStep: "Request a new confirmation email by signing up again, or sign in if you already confirmed.",
    context: { feature: "auth", operation: "confirm your email" },
  });
}

const SCHEMA_MISMATCH_CODES = new Set(["PGRST204", "42703"]);

export function databaseSchemaMismatch(
  upstreamMessage: string,
  context?: ErrorContext,
): HandledError {
  return build({
    code: "database/schema-mismatch",
    userMessage: "Could not save your answer.",
    developerMessage: upstreamMessage,
    nextStep: "Try again. If this keeps happening, note the reference below.",
    context: { feature: "review-log", operation: "save your answer", ...context },
  });
}

export function databaseNotSignedIn(context?: ErrorContext): HandledError {
  return build({
    code: "database/not-signed-in",
    userMessage: "You are not signed in.",
    developerMessage: "No session when reading or writing review_log",
    nextStep: "Sign in and try again.",
    context: { feature: "review-log", operation: "access your review history", ...context },
  });
}

export function sessionBuildFailed(
  upstreamMessage: string,
  context?: ErrorContext,
): HandledError {
  return build({
    code: "session/build-failed",
    userMessage: "Could not prepare your review session.",
    developerMessage: upstreamMessage,
    nextStep: "Go back to Words and try again. If this keeps happening, note the reference below.",
    context: { feature: "review-session", operation: "prepare your review session", ...context },
  });
}

export function reviewFlushFailed(
  upstreamMessage: string,
  context?: ErrorContext,
): HandledError {
  return build({
    code: "review/flush-failed",
    userMessage: "Your grade could not be saved.",
    developerMessage: upstreamMessage,
    nextStep: "Tap Retry. Your session can continue while sync catches up.",
    context: { feature: "review-session", operation: "save your grade", ...context },
  });
}

/**
 * The scheduler will never take this grade (task suspended or retired). The
 * write queue drops the row instead of retrying; this is the one record of it.
 */
export function reviewRefused(
  upstreamMessage: string,
  context?: ErrorContext,
): HandledError {
  return build({
    code: "review/refused",
    userMessage: "This answer was not counted because the card is paused.",
    developerMessage: upstreamMessage,
    context: { feature: "review-session", operation: "save your grade", ...context },
  });
}

type SupabaseLikeError = {
  code?: string;
  message?: string;
};

/**
 * Maps database errors from `learner_language`. Separate from the review-log
 * mapper on purpose: that one hardcodes "Could not save your answer.", which is
 * both wrong copy for a failed *read* of your languages and wrong `feature` for
 * the log — grep-by-feature is the reason this module exists, and one shared
 * mapper quietly attributed every language failure to review-log.
 */
export function fromSupabaseLanguageError(
  error: SupabaseLikeError,
  context?: ErrorContext,
): HandledError {
  const message = error.message ?? "Unknown database error";
  if (error.code && SCHEMA_MISMATCH_CODES.has(error.code)) {
    return build({
      code: "database/schema-mismatch",
      userMessage: "Could not load your languages.",
      developerMessage: message,
      nextStep: "Try again. If this keeps happening, note the reference below.",
      context: { feature: "learner-language", operation: "load your languages", ...context },
    });
  }
  return build({
    code: "internal/unexpected",
    userMessage: "Could not load your languages.",
    developerMessage: `${error.code ?? "unknown"}: ${message}`,
    nextStep: "Try again. If this keeps happening, note the reference below.",
    context: { feature: "learner-language", operation: "load your languages", ...context },
  });
}

/** "You are not signed in", attributed to the language feature rather than the log. */
export function languageNotSignedIn(context?: ErrorContext): HandledError {
  return build({
    code: "database/not-signed-in",
    userMessage: "You are not signed in.",
    developerMessage: "No session when reading or writing learner_language",
    nextStep: "Sign in and try again.",
    context: { feature: "learner-language", operation: "load your languages", ...context },
  });
}

/** Maps PostgREST / Postgres errors from review_log to stable HandledError codes. */
export function fromSupabaseReviewError(
  error: SupabaseLikeError,
  context?: ErrorContext,
): HandledError {
  const message = error.message ?? "Unknown database error";
  if (error.code && SCHEMA_MISMATCH_CODES.has(error.code)) {
    return databaseSchemaMismatch(message, context);
  }
  return build({
    code: "internal/unexpected",
    userMessage: "Could not save your answer.",
    developerMessage: `${error.code ?? "unknown"}: ${message}`,
    nextStep: "Try again. If this keeps happening, note the reference below.",
    context: { feature: "review-log", operation: "save your answer", ...context },
  });
}
