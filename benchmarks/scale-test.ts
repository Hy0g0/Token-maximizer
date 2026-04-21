/**
 * Large-scale benchmark: runs 150 real Stack Overflow questions
 * through the pipeline and measures input token savings + similarity.
 * No LLM response generation — just compression metrics.
 */

import { createPipeline } from "../src/pipeline.js";
import { PROMPT_CODE } from "../src/compressor/index.js";
import { createOllamaEmbedder } from "../src/embeddings/ollama.js";
import { cosineSimilarity } from "../src/similarity.js";
import { writeResults } from "../src/output.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = join(__dirname, "..", "corpus", "stackoverflow-150.json");

interface PromptResult {
  idx: number;
  originalTokens: number;
  finalTokens: number;
  savings: number;
  similarity: number;
  originalLen: number;
  finalLen: number;
  stages: string[];
}

async function main() {
  const prompts: string[] = JSON.parse(readFileSync(CORPUS_PATH, "utf-8"));
  console.log("╔══════════════════════════════════════════════════════════════════════╗");
  console.log("║   SCALE TEST: 150 Stack Overflow questions through pipeline       ║");
  console.log("╚══════════════════════════════════════════════════════════════════════╝");
  console.log(`\nCorpus: ${prompts.length} questions | Model: qwen2.5:0.5b | Prompt: code\n`);

  const pipeline = createPipeline({
    llmSystemPrompt: PROMPT_CODE,
    minCompressionRatio: 0.25,
  });
  const embedder = createOllamaEmbedder();
  const tokKey = "tiktoken/o200k_base";

  const results: PromptResult[] = [];
  let errors = 0;

  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    try {
      const result = await pipeline.optimize(prompt, { skipTranslation: true, skipConcise: true });

      const origTok = result.stages[0].tokenCounts[tokKey];
      const finalTok = result.stages[result.stages.length - 1].tokenCounts[tokKey];
      const savings = result.totalSavings[tokKey];

      const [origEmb, finalEmb] = await Promise.all([
        embedder.embed(prompt),
        embedder.embed(result.final),
      ]);
      const sim = cosineSimilarity(origEmb, finalEmb);

      const stageNames = result.stages.map((s) => s.name);

      results.push({
        idx: i,
        originalTokens: origTok,
        finalTokens: finalTok,
        savings,
        similarity: sim,
        originalLen: prompt.length,
        finalLen: result.final.length,
        stages: stageNames,
      });

      const bar = "█".repeat(Math.max(0, Math.round(savings / 3)));
      const simPct = (sim * 100).toFixed(0);
      process.stdout.write(`  [${String(i + 1).padStart(3)}/${prompts.length}] ${origTok}→${finalTok} tok (${String(savings).padStart(3)}% saved) sim:${simPct}% ${bar}\n`);
    } catch (err) {
      errors++;
      process.stdout.write(`  [${String(i + 1).padStart(3)}/${prompts.length}] ERROR: ${(err as Error).message?.slice(0, 60)}\n`);
    }
  }

  // Statistics
  console.log(`\n${"═".repeat(70)}`);
  console.log("  RESULTS");
  console.log(`${"═".repeat(70)}\n`);

  const savings = results.map((r) => r.savings);
  const sims = results.map((r) => r.similarity * 100);

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const median = (arr: number[]) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const p = (arr: number[], pct: number) => {
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * pct / 100)];
  };

  console.log(`  Prompts processed: ${results.length} / ${prompts.length} (${errors} errors)\n`);
  console.log("  TOKEN SAVINGS (o200k_base):");
  console.log(`    Mean:     ${avg(savings).toFixed(1)}%`);
  console.log(`    Median:   ${median(savings).toFixed(1)}%`);
  console.log(`    P10:      ${p(savings, 10).toFixed(1)}%`);
  console.log(`    P90:      ${p(savings, 90).toFixed(1)}%`);
  console.log(`    Min:      ${Math.min(...savings)}%`);
  console.log(`    Max:      ${Math.max(...savings)}%`);

  console.log(`\n  SEMANTIC SIMILARITY:`);
  console.log(`    Mean:     ${avg(sims).toFixed(1)}%`);
  console.log(`    Median:   ${median(sims).toFixed(1)}%`);
  console.log(`    P10:      ${p(sims, 10).toFixed(1)}%`);
  console.log(`    P90:      ${p(sims, 90).toFixed(1)}%`);
  console.log(`    Min:      ${Math.min(...sims).toFixed(1)}%`);
  console.log(`    Max:      ${Math.max(...sims).toFixed(1)}%`);

  // Distribution buckets
  const savBuckets = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  console.log(`\n  SAVINGS DISTRIBUTION:`);
  for (let b = 0; b < savBuckets.length - 1; b++) {
    const lo = savBuckets[b], hi = savBuckets[b + 1];
    const count = savings.filter((s) => s >= lo && s < hi).length;
    const bar = "█".repeat(count);
    console.log(`    ${String(lo).padStart(3)}-${String(hi).padStart(3)}%: ${bar} (${count})`);
  }

  const simBuckets = [0, 50, 60, 70, 80, 90, 100];
  console.log(`\n  SIMILARITY DISTRIBUTION:`);
  for (let b = 0; b < simBuckets.length - 1; b++) {
    const lo = simBuckets[b], hi = simBuckets[b + 1];
    const count = sims.filter((s) => s >= lo && s < hi).length;
    const bar = "█".repeat(count);
    console.log(`    ${String(lo).padStart(3)}-${String(hi).padStart(3)}%: ${bar} (${count})`);
  }

  // LLM-skipped stats
  const llmSkipped = results.filter((r) => r.stages.some((s) => s.includes("skipped")));
  console.log(`\n  LLM compression skipped: ${llmSkipped.length}/${results.length} (safety floor triggered)`);

  // Append to COMPARISONS.md
  const compPath = join(__dirname, "..", "results", "COMPARISONS.md");
  const now = new Date().toISOString().split("T")[0];
  let md = `\n\n---\n\n### Scale Test — 150 Stack Overflow Questions (${now})\n\n`;
  md += `| Parameter | Value |\n|-----------|-------|\n`;
  md += `| Pipeline model | qwen2.5:0.5b (397MB) |\n`;
  md += `| Compression prompt | code-prompt |\n`;
  md += `| Safety floor | 25% |\n`;
  md += `| Shorthand | off |\n`;
  md += `| Corpus | ${prompts.length} real Stack Overflow questions |\n\n`;
  md += `| Metric | Savings | Similarity |\n`;
  md += `|--------|---------|------------|\n`;
  md += `| Mean | ${avg(savings).toFixed(1)}% | ${avg(sims).toFixed(1)}% |\n`;
  md += `| Median | ${median(savings).toFixed(1)}% | ${median(sims).toFixed(1)}% |\n`;
  md += `| P10 | ${p(savings, 10).toFixed(1)}% | ${p(sims, 10).toFixed(1)}% |\n`;
  md += `| P90 | ${p(savings, 90).toFixed(1)}% | ${p(sims, 90).toFixed(1)}% |\n`;
  md += `| Min | ${Math.min(...savings)}% | ${Math.min(...sims).toFixed(1)}% |\n`;
  md += `| Max | ${Math.max(...savings)}% | ${Math.max(...sims).toFixed(1)}% |\n`;
  md += `\nLLM compression skipped by safety floor: ${llmSkipped.length}/${results.length}\n`;

  md += `\n\`\`\`mermaid\nxychart-beta\n    title "150 SO Questions: Savings Distribution"\n`;
  md += `    x-axis ["0-10", "10-20", "20-30", "30-40", "40-50", "50-60", "60-70", "70-80", "80-90", "90-100"]\n`;
  md += `    y-axis "# of prompts" 0 --> ${Math.max(...savBuckets.map((_, i) => i < savBuckets.length - 1 ? savings.filter((s) => s >= savBuckets[i] && s < savBuckets[i + 1]).length : 0)) + 5}\n`;
  md += `    bar [${savBuckets.slice(0, -1).map((lo, i) => savings.filter((s) => s >= lo && s < savBuckets[i + 1]).length).join(", ")}]\n`;
  md += `\`\`\`\n`;

  md += `\n\`\`\`mermaid\nxychart-beta\n    title "150 SO Questions: Similarity Distribution"\n`;
  md += `    x-axis ["0-50", "50-60", "60-70", "70-80", "80-90", "90-100"]\n`;
  md += `    y-axis "# of prompts"\n`;
  md += `    bar [${simBuckets.slice(0, -1).map((lo, i) => sims.filter((s) => s >= lo && s < simBuckets[i + 1]).length).join(", ")}]\n`;
  md += `\`\`\`\n`;

  const existing = readFileSync(compPath, "utf-8");
  writeFileSync(compPath, existing + md);
  console.log(`\nResults appended to results/COMPARISONS.md`);

  writeResults("scale-test.json", {
    summary: {
      count: results.length,
      errors,
      savings: { mean: +avg(savings).toFixed(1), median: +median(savings).toFixed(1), p10: +p(savings, 10).toFixed(1), p90: +p(savings, 90).toFixed(1), min: Math.min(...savings), max: Math.max(...savings) },
      similarity: { mean: +avg(sims).toFixed(1), median: +median(sims).toFixed(1), p10: +p(sims, 10).toFixed(1), p90: +p(sims, 90).toFixed(1), min: +Math.min(...sims).toFixed(1), max: +Math.max(...sims).toFixed(1) },
    },
    results,
  });
}

main().catch((err) => {
  console.error("Scale test failed:", err);
  process.exit(1);
});
