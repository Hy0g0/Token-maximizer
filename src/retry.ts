/**
 * Run `fn` with exponential-backoff retries on transient failures.
 *
 * A failure is considered transient if the predicate returns true (the
 * default treats AbortError, fetch network errors and 5xx HTTP responses
 * as transient).
 */
export interface RetryOptions {
  attempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  isTransient?: (err: unknown) => boolean;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
}

const DEFAULTS: Required<Pick<RetryOptions, "attempts" | "initialDelayMs" | "maxDelayMs">> = {
  attempts: 3,
  initialDelayMs: 250,
  maxDelayMs: 2_000,
};

const DEFAULT_TRANSIENT_PATTERN =
  /(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|network|TimeoutError|AbortError|Headers|socket hang up|premature close|ENOTFOUND|HTTP 5\d\d)/i;

export function isTransientError(err: unknown): boolean {
  if (err instanceof Error) {
    if (DEFAULT_TRANSIENT_PATTERN.test(err.message)) return true;
    if ("code" in err && typeof err.code === "string" && /^E[A-Z]+/.test(err.code)) return true;
    if (err.name === "AbortError" || err.name === "TimeoutError") return true;
  }
  return false;
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { attempts, initialDelayMs, maxDelayMs } = { ...DEFAULTS, ...options };
  const isTransient = options.isTransient ?? isTransientError;

  let delay = initialDelayMs;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === attempts || !isTransient(err)) throw err;
      options.onRetry?.(err, attempt, delay);
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
  throw lastErr;
}
