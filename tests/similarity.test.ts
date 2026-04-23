import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cosineSimilarity } from "../src/similarity.js";

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
  });

  it("returns 0 for orthogonal vectors", () => {
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  });

  it("returns -1 for opposite vectors", () => {
    const sim = cosineSimilarity([1, 1], [-1, -1]);
    assert.ok(Math.abs(sim - -1) < 1e-9, `expected ~-1, got ${sim}`);
  });

  it("returns 0 when either vector is all zeros", () => {
    assert.equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0);
    assert.equal(cosineSimilarity([1, 2, 3], [0, 0, 0]), 0);
  });

  it("is symmetric", () => {
    const a = [0.5, 0.3, 0.8];
    const b = [0.7, 0.1, 0.6];
    assert.equal(cosineSimilarity(a, b), cosineSimilarity(b, a));
  });

  it("throws on length mismatch", () => {
    assert.throws(
      () => cosineSimilarity([1, 2], [1, 2, 3]),
      /Vector length mismatch/,
    );
  });
});
