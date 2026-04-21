/**
 * Shorthand vs Plain English comparison.
 *
 * Sends the same prompts in 3 forms to an LLM and compares:
 * 1. Original verbose English
 * 2. Pipeline-compressed (rules + LLM rewrite)
 * 3. Pipeline-compressed + shorthand
 *
 * Also tests adding "be concise" output instructions to reduce response tokens.
 *
 * Measures: input tokens, output tokens, output quality (manual inspection).
 */

import { createPipeline } from "../src/pipeline.js";
import { PROMPT_CONSERVATIVE } from "../src/compressor/index.js";
import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";
import { getConfig } from "../src/config.js";
import { printTable, writeResults } from "../src/output.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const PROMPTS = [
  "Could you please explain how to fix a race condition in my Node.js application? Basically, two concurrent requests are reading and writing to the same database row. I think that this is really causing issues in production. Thank you!",
  "I would like you to design a RESTful API for a task management application. It would be great if it could support creating, reading, updating, and deleting tasks. I believe that each task should have a title, description, status, and priority. In order to make it complete, please also add pagination. Cheers!",
  "Could you please explain the difference between optimistic and pessimistic locking in databases? I was wondering if you could provide examples of when to use each approach. Thanks in advance!",
];

const CONCISE_SUFFIX = "\n\nBe concise. Answer in as few words as possible.";

interface TestResult {
  prompt: string;
  variant: string;
  inputText: string;
  inputTokens: number;
  outputText: string;
  outputTokens: number;
  totalTokens: number;
}

async function askOllama(prompt: string): Promise<{ response: string; promptTokens: number; responseTokens: number }> {
  const config = getConfig();
  const resp = await fetch(`${config.ollamaHost}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.ollamaBenchModel,
      prompt,
      stream: false,
      options: { num_predict: 200 },
    }),
  });

  if (!resp.ok) throw new Error(`Ollama failed: ${resp.status}`);

  const data = (await resp.json()) as {
    response: string;
    prompt_eval_count?: number;
    eval_count?: number;
  };

  return {
    response: data.response.trim(),
    promptTokens: data.prompt_eval_count ?? 0,
    responseTokens: data.eval_count ?? 0,
  };
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════════════╗");
  console.log("║  SHORTHAND COMPARISON: Do LLMs understand abbreviated prompts?    ║");
  console.log("╚══════════════════════════════════════════════════════════════════════╝\n");

  const pipeline = createPipeline({ llmSystemPrompt: PROMPT_CONSERVATIVE });
  const o200k = createTiktokenTokenizer("o200k_base");
  const results: TestResult[] = [];

  for (let i = 0; i < PROMPTS.length; i++) {
    const original = PROMPTS[i];
    console.log(`\n${"=".repeat(70)}`);
    console.log(`PROMPT ${i + 1}: "${original.slice(0, 60)}..."`);
    console.log("=".repeat(70));

    // Get compressed variants
    const compressed = await pipeline.optimize(original, { skipConcise: true });
    const withShorthand = await pipeline.optimize(original, { skipShorthand: false, skipConcise: true });

    const variants: Array<{ name: string; text: string }> = [
      { name: "1. Original (verbose)", text: original },
      { name: "2. Compressed (rules+LLM)", text: compressed.final },
      { name: "3. Compressed + shorthand", text: withShorthand.final },
      { name: "4. Original + 'be concise'", text: original + CONCISE_SUFFIX },
      { name: "5. Compressed + 'be concise'", text: compressed.final + CONCISE_SUFFIX },
      { name: "6. Shorthand + 'be concise'", text: withShorthand.final + CONCISE_SUFFIX },
    ];

    for (const v of variants) {
      console.log(`\n--- ${v.name} ---`);
      console.log(`  INPUT: ${v.text.slice(0, 80)}${v.text.length > 80 ? "..." : ""}`);

      const inputTokens = await o200k.countTokens(v.text);
      const { response, responseTokens } = await askOllama(v.text);
      const outputTokens = await o200k.countTokens(response);

      console.log(`  OUTPUT (${outputTokens} tok): ${response.slice(0, 120)}${response.length > 120 ? "..." : ""}`);
      console.log(`  INPUT: ${inputTokens} tok | OUTPUT: ${outputTokens} tok | TOTAL: ${inputTokens + outputTokens} tok`);

      results.push({
        prompt: `Prompt ${i + 1}`,
        variant: v.name,
        inputText: v.text,
        inputTokens,
        outputText: response,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      });
    }
  }

  // Summary table
  console.log("\n\n" + "=".repeat(75));
  console.log("SUMMARY");
  console.log("=".repeat(75) + "\n");

  // Group by prompt
  for (let i = 0; i < PROMPTS.length; i++) {
    const promptResults = results.filter((r) => r.prompt === `Prompt ${i + 1}`);
    console.log(`\n--- Prompt ${i + 1} ---\n`);

    const headers = ["Variant", "Input tok", "Output tok", "Total tok", "Total savings"];
    const baseline = promptResults[0].totalTokens;
    const rows = promptResults.map((r) => [
      r.variant,
      String(r.inputTokens),
      String(r.outputTokens),
      String(r.totalTokens),
      r.variant === "1. Original (verbose)" ? "baseline" : `${Math.round((1 - r.totalTokens / baseline) * 100)}%`,
    ]);

    printTable(headers, rows);
  }

  // Aggregate averages
  console.log("\n\n--- Averages Across All Prompts ---\n");

  const variantNames = [...new Set(results.map((r) => r.variant))];
  const avgHeaders = ["Variant", "Avg Input", "Avg Output", "Avg Total", "Avg Savings"];
  const baselineAvgTotal = results
    .filter((r) => r.variant === variantNames[0])
    .reduce((s, r) => s + r.totalTokens, 0) / PROMPTS.length;

  const avgRows = variantNames.map((name) => {
    const vResults = results.filter((r) => r.variant === name);
    const avgIn = Math.round(vResults.reduce((s, r) => s + r.inputTokens, 0) / vResults.length);
    const avgOut = Math.round(vResults.reduce((s, r) => s + r.outputTokens, 0) / vResults.length);
    const avgTotal = Math.round(vResults.reduce((s, r) => s + r.totalTokens, 0) / vResults.length);
    return [
      name,
      String(avgIn),
      String(avgOut),
      String(avgTotal),
      name === variantNames[0] ? "baseline" : `${Math.round((1 - avgTotal / baselineAvgTotal) * 100)}%`,
    ];
  });

  printTable(avgHeaders, avgRows);

  writeResults("shorthand-comparison.json", results);

  // Append to COMPARISONS.md
  const compPath = join(__dirname, "..", "results", "COMPARISONS.md");
  const now = new Date().toISOString().split("T")[0];
  let mdBlock = `\n\n---\n\n### Output Token Test — "Be Concise" Instruction (${now})\n\n`;
  mdBlock += `| Parameter | Value |\n|-----------|-------|\n`;
  mdBlock += `| Pipeline model | qwen2.5:0.5b (397MB) |\n`;
  mdBlock += `| Compression prompt | conservative |\n`;
  mdBlock += `| Bench model (responses) | qwen2.5 (7B) |\n`;
  mdBlock += `| Prompts | ${PROMPTS.length} English |\n\n`;

  const variantNames2 = [...new Set(results.map((r) => r.variant))];
  mdBlock += `| Variant | Avg Input | Avg Output | Avg Total | Savings |\n`;
  mdBlock += `|---------|-----------|------------|-----------|--------|\n`;
  for (const name of variantNames2) {
    const vResults = results.filter((r) => r.variant === name);
    const avgIn = Math.round(vResults.reduce((s, r) => s + r.inputTokens, 0) / vResults.length);
    const avgOut = Math.round(vResults.reduce((s, r) => s + r.outputTokens, 0) / vResults.length);
    const avgTotal = Math.round(vResults.reduce((s, r) => s + r.totalTokens, 0) / vResults.length);
    const baseTotal = results.filter((r) => r.variant === variantNames2[0]).reduce((s, r) => s + r.totalTokens, 0) / PROMPTS.length;
    const savings = name === variantNames2[0] ? "baseline" : `${Math.round((1 - avgTotal / baseTotal) * 100)}%`;
    mdBlock += `| ${name} | ${avgIn} | ${avgOut} | ${avgTotal} | ${savings} |\n`;
  }

  const existing = readFileSync(compPath, "utf-8");
  writeFileSync(compPath, existing + mdBlock);
  console.log("\nResults appended to results/COMPARISONS.md\n");
}

main().catch((err) => {
  console.error("Shorthand comparison failed:", err);
  process.exit(1);
});
