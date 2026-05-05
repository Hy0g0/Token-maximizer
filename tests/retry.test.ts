import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { withRetry, isTransientError } from "../src/retry.js";

describe("isTransientError", () => {
  it("flags ECONNREFUSED messages", () => {
    assert.ok(isTransientError(new Error("connect ECONNREFUSED 127.0.0.1:5000")));
  });

  it("flags AbortError by name", () => {
    const e = new Error("aborted");
    e.name = "AbortError";
    assert.ok(isTransientError(e));
  });

  it("flags fetch failed", () => {
    assert.ok(isTransientError(new Error("fetch failed")));
  });

  it("flags HTTP 500-range errors", () => {
    assert.ok(isTransientError(new Error("HTTP 503: service unavailable")));
  });

  it("does NOT flag 4xx errors", () => {
    assert.ok(!isTransientError(new Error("HTTP 404: not found")));
  });

  it("does NOT flag generic logic errors", () => {
    assert.ok(!isTransientError(new Error("invalid argument")));
  });
});

describe("withRetry", () => {
  it("returns the value on first success", async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      return 42;
    });
    assert.equal(result, 42);
    assert.equal(calls, 1);
  });

  it("retries transient failures and eventually succeeds", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls++;
        if (calls < 3) throw new Error("ECONNREFUSED");
        return "ok";
      },
      { initialDelayMs: 1 },
    );
    assert.equal(result, "ok");
    assert.equal(calls, 3);
  });

  it("does NOT retry non-transient errors", async () => {
    let calls = 0;
    await assert.rejects(
      () =>
        withRetry(
          async () => {
            calls++;
            throw new Error("invalid argument");
          },
          { initialDelayMs: 1 },
        ),
      /invalid argument/,
    );
    assert.equal(calls, 1);
  });

  it("gives up after `attempts` retries and rethrows", async () => {
    let calls = 0;
    await assert.rejects(
      () =>
        withRetry(
          async () => {
            calls++;
            throw new Error("ECONNREFUSED");
          },
          { attempts: 3, initialDelayMs: 1 },
        ),
      /ECONNREFUSED/,
    );
    assert.equal(calls, 3);
  });

  it("calls onRetry callback", async () => {
    const events: number[] = [];
    let calls = 0;
    await withRetry(
      async () => {
        calls++;
        if (calls < 2) throw new Error("ETIMEDOUT");
        return 1;
      },
      { initialDelayMs: 1, onRetry: (_e, attempt) => events.push(attempt) },
    );
    assert.deepEqual(events, [1]);
  });
});
