import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPipeline } from "../src/pipeline.js";

const OFFLINE_OPTS = {
  skipLlm: true,
  skipShorthand: true,
  skipTranslation: true,
} as const;

describe("pipeline (offline mode)", () => {
  it("runs through rule compression + concise stage with no external services", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize(
      "Could you please write a sorting function? Thanks!",
      OFFLINE_OPTS,
    );

    const stageNames = result.stages.map((s) => s.name);
    assert.ok(stageNames.includes("original"));
    assert.ok(stageNames.includes("rule-compressed"));
    assert.ok(stageNames.includes("concise-suffix"));
    assert.ok(!stageNames.some((n) => n.startsWith("llm-compressed")));
  });

  it("achieves measurable token savings on verbose prompts", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize(
      "Could you please refactor this function in order to make it cleaner? I would really appreciate it. Thanks in advance!",
      { ...OFFLINE_OPTS, skipConcise: true },
    );

    const tok = "tiktoken/o200k_base";
    assert.ok(result.totalSavings[tok] > 20, `expected > 20% savings, got ${result.totalSavings[tok]}%`);
  });

  it("appends 'Be concise' suffix by default", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize("Refactor my code.", OFFLINE_OPTS);
    assert.ok(result.final.endsWith("Be concise."));
  });

  it("respects skipConcise: true", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize("Refactor my code.", {
      ...OFFLINE_OPTS,
      skipConcise: true,
    });
    assert.ok(!result.final.includes("Be concise"));
  });

  it("uses custom conciseSuffix", async () => {
    const pipeline = createPipeline({ conciseSuffix: "\n\nKeep it short." });
    const result = await pipeline.optimize("Refactor my code.", OFFLINE_OPTS);
    assert.ok(result.final.endsWith("Keep it short."));
  });

  it("reports rules applied", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize(
      "Could you please debug this. Thanks!",
      OFFLINE_OPTS,
    );
    assert.ok(result.rulesApplied.length > 0);
    assert.ok(result.rulesApplied.some((r) => r.includes("could you please")));
  });

  it("emits token counts at every stage", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize("Please refactor my code.", OFFLINE_OPTS);
    for (const stage of result.stages) {
      assert.ok(stage.tokenCounts["tiktoken/o200k_base"] > 0);
      assert.ok(stage.tokenCounts["tiktoken/cl100k_base"] > 0);
    }
  });

  it("returns the final stage text in result.final", async () => {
    const pipeline = createPipeline();
    const result = await pipeline.optimize("Please refactor my code.", OFFLINE_OPTS);
    assert.equal(result.final, result.stages[result.stages.length - 1].text);
  });
});
