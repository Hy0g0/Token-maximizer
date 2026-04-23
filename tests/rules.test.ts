import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRulesCompressor } from "../src/compressor/rules.js";

describe("rules compressor", () => {
  const rules = createRulesCompressor();

  it("strips leading 'could you please'", async () => {
    const { text, removals } = await rules.compress(
      "Could you please write a function",
    );
    assert.equal(text, "Write a function");
    assert.ok(removals.includes("could you please"));
  });

  it("strips leading 'I was wondering if you could'", async () => {
    const { text } = await rules.compress(
      "I was wondering if you could explain async/await",
    );
    assert.equal(text, "Explain async/await");
  });

  it("removes inline filler 'I think that'", async () => {
    const { text, removals } = await rules.compress(
      "I think that this approach works.",
    );
    assert.equal(text, "This approach works.");
    assert.ok(removals.includes("I think that"));
  });

  it("rewrites verbose constructions", async () => {
    const { text, removals } = await rules.compress(
      "Refactor this in order to make it cleaner",
    );
    assert.equal(text, "Refactor this to make it cleaner");
    assert.ok(removals.includes("in order to -> to"));
  });

  it("removes redundant qualifiers", async () => {
    const { text } = await rules.compress("This is very really important");
    assert.equal(text, "This is important");
  });

  it("strips trailing pleasantries", async () => {
    const { text, removals } = await rules.compress(
      "Help me debug this. Thanks in advance.",
    );
    assert.equal(text, "Help me debug this.");
    assert.ok(removals.includes("thanks in advance"));
  });

  it("strips trailing 'Thanks!' on its own", async () => {
    const { text, removals } = await rules.compress("Refactor this. Thanks!");
    assert.equal(text, "Refactor this.");
    assert.ok(removals.includes("trailing thanks"));
  });

  it("returns empty removals when nothing matches", async () => {
    const { text, removals } = await rules.compress("Refactor this function.");
    assert.equal(text, "Refactor this function.");
    assert.deepEqual(removals, []);
  });

  it("preserves technical content", async () => {
    const input =
      "Could you please write a function `sum(a: number, b: number): number` that returns a + b? Thanks!";
    const { text } = await rules.compress(input);
    assert.ok(text.includes("`sum(a: number, b: number): number`"));
    assert.ok(text.includes("a + b"));
    assert.ok(!text.includes("Could you please"));
    assert.ok(!text.endsWith("Thanks!"));
  });

  it("collapses multiple spaces left by removals", async () => {
    const { text } = await rules.compress("Please   write code  please");
    assert.ok(!text.includes("   "));
    assert.ok(!text.includes("  "));
  });

  it("capitalises the first letter after stripping leading filler", async () => {
    const { text } = await rules.compress("could you please run the tests");
    assert.equal(text[0], "R");
  });

  it("is idempotent — running twice yields the same result", async () => {
    const input = "Could you please refactor this in order to be cleaner. Thanks!";
    const first = await rules.compress(input);
    const second = await rules.compress(first.text);
    assert.equal(second.text, first.text);
  });
});
