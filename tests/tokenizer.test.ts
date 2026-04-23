import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";

describe("tiktoken tokenizer", () => {
  it("counts tokens for o200k_base", async () => {
    const tok = createTiktokenTokenizer("o200k_base");
    const count = await tok.countTokens("Hello, world!");
    assert.ok(count > 0 && count < 10);
  });

  it("counts tokens for cl100k_base", async () => {
    const tok = createTiktokenTokenizer("cl100k_base");
    const count = await tok.countTokens("Hello, world!");
    assert.ok(count > 0 && count < 10);
  });

  it("returns 0 for empty input", async () => {
    const tok = createTiktokenTokenizer("o200k_base");
    assert.equal(await tok.countTokens(""), 0);
  });

  it("counts more tokens for longer text", async () => {
    const tok = createTiktokenTokenizer("o200k_base");
    const short = await tok.countTokens("hi");
    const long = await tok.countTokens(
      "This is a much longer sentence with many more words.",
    );
    assert.ok(long > short);
  });

  it("throws for unknown encoding", () => {
    assert.throws(() => createTiktokenTokenizer("unknown"));
  });

  it("exposes its name", () => {
    const tok = createTiktokenTokenizer("o200k_base");
    assert.equal(tok.name, "tiktoken/o200k_base");
  });
});
