/**
 * Code-focused test: sends real coding prompts through the pipeline,
 * then compares LLM responses (original vs optimized) side by side.
 */

import { createPipeline } from "../src/pipeline.js";
import { PROMPT_CONSERVATIVE, PROMPT_CODE } from "../src/compressor/index.js";
import { getConfig } from "../src/config.js";
import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";
import { createOllamaEmbedder } from "../src/embeddings/ollama.js";
import { cosineSimilarity } from "../src/similarity.js";
import { writeResults } from "../src/output.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONCISE_SUFFIX = "\n\nBe concise.";

const CODE_PROMPTS = [
  "Could you please write a TypeScript function that debounces another function? I would like it to support both leading and trailing edge execution. It would be great if you could also make it generic so it preserves the original function's type signature. Thanks!",
  "I'm having trouble with my React component re-rendering too many times. I was wondering if you could explain the most common causes of unnecessary re-renders and how to fix them? I think useMemo and useCallback might help but I'm not really sure when to use each one. Thank you!",
  "Can you please help me write a SQL query that finds all customers who have placed more than 3 orders in the last 30 days, along with their total spend? I believe we need to join the customers and orders tables. It would be nice if the results were sorted by total spend descending. Thanks in advance!",
  "I need you to implement a simple LRU cache in Python. It should support get and put operations in O(1) time complexity. I was wondering if you could use an OrderedDict or a doubly linked list approach. Please include type hints. Thank you!",
  "Could you please explain how to set up a CI/CD pipeline with GitHub Actions for a Node.js project? I would like it to run tests, lint the code, and deploy to AWS if all checks pass. It would be great if you could also add caching for node_modules. Cheers!",
];

interface TestResult {
  promptIdx: number;
  original: {
    prompt: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    response: string;
  };
  optimized: {
    prompt: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    response: string;
  };
  savings: {
    inputPct: number;
    outputPct: number;
    totalPct: number;
  };
  responseSimilarity: number;
}

async function askOllama(
  prompt: string,
): Promise<{ response: string; promptTokens: number; responseTokens: number }> {
  const config = getConfig();
  const resp = await fetch(`${config.ollamaHost}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.ollamaBenchModel,
      prompt,
      stream: false,
      options: { num_predict: 300 },
    }),
    signal: AbortSignal.timeout(180_000),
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

interface PipelineVariant {
  name: string;
  llmSystemPrompt: string;
  minCompressionRatio: number;
}

const VARIANTS: PipelineVariant[] = [
  { name: "conservative (no floor)", llmSystemPrompt: PROMPT_CONSERVATIVE, minCompressionRatio: 0 },
  { name: "conservative + 25% floor", llmSystemPrompt: PROMPT_CONSERVATIVE, minCompressionRatio: 0.25 },
  { name: "code-prompt + 25% floor", llmSystemPrompt: PROMPT_CODE, minCompressionRatio: 0.25 },
];

async function runVariant(
  variant: PipelineVariant,
  o200k: ReturnType<typeof createTiktokenTokenizer>,
  embedder: ReturnType<typeof createOllamaEmbedder>,
): Promise<TestResult[]> {
  const pipeline = createPipeline({
    llmSystemPrompt: variant.llmSystemPrompt,
    minCompressionRatio: variant.minCompressionRatio,
  });
  const results: TestResult[] = [];

  for (let i = 0; i < CODE_PROMPTS.length; i++) {
    const original = CODE_PROMPTS[i];
    const optimized = await pipeline.optimize(original, { skipTranslation: true, skipConcise: true });
    const optimizedWithConcise = optimized.final + CONCISE_SUFFIX;

    const origInputTok = await o200k.countTokens(original);
    const optInputTok = await o200k.countTokens(optimizedWithConcise);

    const origResp = await askOllama(original);
    const optResp = await askOllama(optimizedWithConcise);

    const origOutTok = await o200k.countTokens(origResp.response);
    const optOutTok = await o200k.countTokens(optResp.response);

    const [origEmb, optEmb] = await Promise.all([
      embedder.embed(origResp.response),
      embedder.embed(optResp.response),
    ]);
    const responseSim = cosineSimilarity(origEmb, optEmb);

    const origTotal = origInputTok + origOutTok;
    const optTotal = optInputTok + optOutTok;

    console.log(`  [#${i + 1}] in: ${origInputTok}→${optInputTok} | out: ${origOutTok}→${optOutTok} | total: ${origTotal}→${optTotal} (${Math.round((1 - optTotal / origTotal) * 100)}%) | sim: ${(responseSim * 100).toFixed(1)}%`);
    console.log(`         OPT: "${optimized.final.slice(0, 80)}${optimized.final.length > 80 ? "..." : ""}"`);

    const stageNames = optimized.stages.map((s) => s.name).join(" → ");
    console.log(`         stages: ${stageNames}`);

    results.push({
      promptIdx: i,
      original: {
        prompt: original,
        inputTokens: origInputTok,
        outputTokens: origOutTok,
        totalTokens: origTotal,
        response: origResp.response,
      },
      optimized: {
        prompt: optimizedWithConcise,
        inputTokens: optInputTok,
        outputTokens: optOutTok,
        totalTokens: optTotal,
        response: optResp.response,
      },
      savings: {
        inputPct: Math.round((1 - optInputTok / origInputTok) * 100),
        outputPct: Math.round((1 - optOutTok / origOutTok) * 100),
        totalPct: Math.round((1 - optTotal / origTotal) * 100),
      },
      responseSimilarity: responseSim,
    });
  }

  return results;
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════════════╗");
  console.log("║   CODE A/B TEST: Comparing pipeline variants on coding prompts    ║");
  console.log("╚══════════════════════════════════════════════════════════════════════╝\n");

  const o200k = createTiktokenTokenizer("o200k_base");
  const embedder = createOllamaEmbedder();

  const allResults: Array<{ variant: string; results: TestResult[] }> = [];

  for (const variant of VARIANTS) {
    console.log(`\n${"━".repeat(70)}`);
    console.log(`  VARIANT: ${variant.name}`);
    console.log(`${"━".repeat(70)}\n`);

    const results = await runVariant(variant, o200k, embedder);
    allResults.push({ variant: variant.name, results });
  }

  // Summary comparison
  console.log(`\n\n${"═".repeat(70)}`);
  console.log("  COMPARISON SUMMARY — Code Prompts + 'be concise'");
  console.log(`${"═".repeat(70)}\n`);

  console.log("| Variant                       | Avg Input Sav | Avg Output Sav | Avg Total Sav | Avg Resp Sim |");
  console.log("|-------------------------------|---------------|----------------|---------------|--------------|");

  const summaryRows: Array<{ name: string; avgIn: number; avgOut: number; avgTotal: number; avgSim: number }> = [];

  for (const { variant, results } of allResults) {
    const avgIn = Math.round(results.reduce((s, r) => s + r.savings.inputPct, 0) / results.length);
    const avgOut = Math.round(results.reduce((s, r) => s + r.savings.outputPct, 0) / results.length);
    const avgTotal = Math.round(results.reduce((s, r) => s + r.savings.totalPct, 0) / results.length);
    const avgSim = +(results.reduce((s, r) => s + r.responseSimilarity, 0) / results.length * 100).toFixed(1);

    console.log(`| ${variant.padEnd(29)} | ${String(avgIn + "%").padStart(13)} | ${String(avgOut + "%").padStart(14)} | ${String(avgTotal + "%").padStart(13)} | ${String(avgSim + "%").padStart(12)} |`);
    summaryRows.push({ name: variant, avgIn, avgOut, avgTotal, avgSim });
  }

  // Per-prompt breakdown
  console.log(`\n--- Per-prompt detail ---\n`);
  console.log("| # | Variant                       | Orig Total | Opt Total | Savings | Resp Sim |");
  console.log("|---|-------------------------------|------------|-----------|---------|----------|");
  for (const { variant, results } of allResults) {
    for (const r of results) {
      console.log(`| ${r.promptIdx + 1} | ${variant.padEnd(29)} | ${String(r.original.totalTokens).padStart(10)} | ${String(r.optimized.totalTokens).padStart(9)} | ${String(r.savings.totalPct + "%").padStart(7)} | ${String((r.responseSimilarity * 100).toFixed(1) + "%").padStart(8)} |`);
    }
  }

  // Append to COMPARISONS.md
  const compPath = join(__dirname, "..", "results", "COMPARISONS.md");
  const now = new Date().toISOString().split("T")[0];
  let md = `\n\n---\n\n### Code Prompt A/B Test (${now})\n\n`;
  md += `| Parameter | Value |\n|-----------|-------|\n`;
  md += `| Pipeline model | qwen2.5:0.5b (397MB) |\n`;
  md += `| Bench model | qwen2.5 (7B) |\n`;
  md += `| Prompts | ${CODE_PROMPTS.length} coding prompts |\n`;
  md += `| Concise suffix | Yes |\n\n`;
  md += `| Variant | Avg Input Sav | Avg Output Sav | Avg Total Sav | Avg Resp Sim |\n`;
  md += `|---------|---------------|----------------|---------------|-------------|\n`;
  for (const r of summaryRows) {
    md += `| ${r.name} | ${r.avgIn}% | ${r.avgOut}% | ${r.avgTotal}% | ${r.avgSim}% |\n`;
  }

  md += `\n**Per-prompt detail:**\n\n`;
  md += `| # | Variant | Orig | Opt | Savings | Resp Sim |\n`;
  md += `|---|---------|------|-----|---------|----------|\n`;
  for (const { variant, results } of allResults) {
    for (const r of results) {
      md += `| ${r.promptIdx + 1} | ${variant} | ${r.original.totalTokens} | ${r.optimized.totalTokens} | ${r.savings.totalPct}% | ${(r.responseSimilarity * 100).toFixed(1)}% |\n`;
    }
  }

  const existing = readFileSync(compPath, "utf-8");
  writeFileSync(compPath, existing + md);
  console.log(`\nResults appended to results/COMPARISONS.md`);

  writeResults("code-test.json", allResults);
}

main().catch((err) => {
  console.error("Code test failed:", err);
  process.exit(1);
});
