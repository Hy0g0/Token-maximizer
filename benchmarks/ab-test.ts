/**
 * A/B test runner: compares different compression prompt strategies
 * on the same set of prompts. Results are appended to COMPARISONS.md.
 */

import { createPipeline, type PipelineOptions } from "../src/pipeline.js";
import {
  PROMPT_AGGRESSIVE,
  PROMPT_CONSERVATIVE,
  PROMPT_MINIMAL,
} from "../src/compressor/index.js";
import { createOllamaEmbedder } from "../src/embeddings/ollama.js";
import { cosineSimilarity } from "../src/similarity.js";
import { writeResults } from "../src/output.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const PROMPTS = [
  "Could you please refactor the following function by extracting the validation logic into a separate helper method? I would like you to ensure the extracted method is reusable and has proper error handling. Thanks in advance!",
  "I was wondering if you could explain how to fix a race condition in my Node.js application. Basically, two concurrent requests are reading and writing to the same database row. I think that this is really causing issues in production. Thank you!",
  "Please design a RESTful API for a task management application. It would be great if it could support creating, reading, updating, and deleting tasks. I believe that each task should have a title, description, status, and priority. In order to make it complete, please also add pagination. Cheers!",
];

interface Variant {
  name: string;
  promptStyle: string;
  llmSystemPrompt: string;
  pipelineOptions: PipelineOptions;
}

const VARIANTS: Variant[] = [
  {
    name: "aggressive",
    promptStyle: "aggressive",
    llmSystemPrompt: PROMPT_AGGRESSIVE,
    pipelineOptions: {},
  },
  {
    name: "conservative",
    promptStyle: "conservative",
    llmSystemPrompt: PROMPT_CONSERVATIVE,
    pipelineOptions: {},
  },
  {
    name: "minimal",
    promptStyle: "minimal",
    llmSystemPrompt: PROMPT_MINIMAL,
    pipelineOptions: {},
  },
  {
    name: "rules-only",
    promptStyle: "none (rules only)",
    llmSystemPrompt: PROMPT_AGGRESSIVE,
    pipelineOptions: { skipLlm: true, skipShorthand: true },
  },
  {
    name: "conservative+no-shorthand",
    promptStyle: "conservative",
    llmSystemPrompt: PROMPT_CONSERVATIVE,
    pipelineOptions: { skipShorthand: true },
  },
];

interface VariantResult {
  variant: string;
  promptStyle: string;
  results: Array<{
    promptIdx: number;
    originalTokens: number;
    finalTokens: number;
    savings: number;
    similarity: number;
    finalText: string;
  }>;
  avgSavings: number;
  avgSimilarity: number;
  minSimilarity: number;
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════════╗");
  console.log("║     A/B TEST: Comparing Compression Prompt Strategies         ║");
  console.log("╚══════════════════════════════════════════════════════════════════╝\n");

  const embedder = createOllamaEmbedder();
  const tokKey = "tiktoken/o200k_base";
  const allVariantResults: VariantResult[] = [];

  for (const variant of VARIANTS) {
    console.log(`\n${"━".repeat(70)}`);
    console.log(`  VARIANT: ${variant.name} (prompt: ${variant.promptStyle})`);
    console.log(`${"━".repeat(70)}\n`);

    const pipeline = createPipeline({ llmSystemPrompt: variant.llmSystemPrompt });
    const results: VariantResult["results"] = [];

    for (let i = 0; i < PROMPTS.length; i++) {
      const prompt = PROMPTS[i];
      const result = await pipeline.optimize(prompt, {
        skipTranslation: true,
        skipConcise: true,
        ...variant.pipelineOptions,
      });

      const [origEmbed, finalEmbed] = await Promise.all([
        embedder.embed(prompt),
        embedder.embed(result.final),
      ]);
      const similarity = cosineSimilarity(origEmbed, finalEmbed);

      const originalTokens = result.stages[0].tokenCounts[tokKey];
      const finalTokens = result.stages[result.stages.length - 1].tokenCounts[tokKey];
      const savings = result.totalSavings[tokKey];

      console.log(`  [#${i + 1}] ${originalTokens} → ${finalTokens} tokens (${savings}% saved, ${(similarity * 100).toFixed(1)}% sim)`);
      console.log(`         "${result.final.slice(0, 80)}${result.final.length > 80 ? "..." : ""}"`);

      results.push({
        promptIdx: i,
        originalTokens,
        finalTokens,
        savings,
        similarity,
        finalText: result.final,
      });
    }

    const avgSavings = Math.round(results.reduce((s, r) => s + r.savings, 0) / results.length);
    const avgSimilarity = +(results.reduce((s, r) => s + r.similarity, 0) / results.length * 100).toFixed(1);
    const minSimilarity = +(Math.min(...results.map((r) => r.similarity)) * 100).toFixed(1);

    allVariantResults.push({
      variant: variant.name,
      promptStyle: variant.promptStyle,
      results,
      avgSavings,
      avgSimilarity,
      minSimilarity,
    });
  }

  // Summary
  console.log("\n\n" + "═".repeat(70));
  console.log("  COMPARISON SUMMARY (English prompts, o200k_base)");
  console.log("═".repeat(70) + "\n");

  console.log(
    "| Variant                   | Avg Savings | Avg Similarity | Min Similarity |"
  );
  console.log(
    "|---------------------------|-------------|----------------|----------------|"
  );
  for (const v of allVariantResults) {
    console.log(
      `| ${v.variant.padEnd(25)} | ${String(v.avgSavings + "%").padEnd(11)} | ${String(v.avgSimilarity + "%").padEnd(14)} | ${String(v.minSimilarity + "%").padEnd(14)} |`
    );
  }

  // Append to COMPARISONS.md
  const compPath = join(__dirname, "..", "results", "COMPARISONS.md");
  const now = new Date().toISOString().split("T")[0];
  let mdBlock = `\n\n---\n\n### A/B Test — Compression Prompt Comparison (${now})\n\n`;
  mdBlock += `| Parameter | Value |\n|-----------|-------|\n`;
  mdBlock += `| Pipeline model | qwen2.5:0.5b (397MB) |\n`;
  mdBlock += `| Translation | skipped (EN-only test) |\n`;
  mdBlock += `| Token counter | tiktoken o200k_base |\n`;
  mdBlock += `| Prompts | ${PROMPTS.length} English |\n\n`;
  mdBlock += `| Variant | Prompt Style | Avg Savings | Avg Similarity | Min Similarity |\n`;
  mdBlock += `|---------|-------------|-------------|----------------|----------------|\n`;
  for (const v of allVariantResults) {
    mdBlock += `| ${v.variant} | ${v.promptStyle} | ${v.avgSavings}% | ${v.avgSimilarity}% | ${v.minSimilarity}% |\n`;
  }
  mdBlock += `\n**Best tradeoff**: *(to be determined after review)*\n`;

  const existing = readFileSync(compPath, "utf-8");
  writeFileSync(compPath, existing + mdBlock);
  console.log(`\nResults appended to results/COMPARISONS.md`);

  writeResults("ab-test.json", allVariantResults);
}

main().catch((err) => {
  console.error("A/B test failed:", err);
  process.exit(1);
});
