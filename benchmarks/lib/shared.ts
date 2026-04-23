/**
 * Shared utilities for benchmark scripts.
 * Deduplicates common patterns: Ollama generation, COMPARISONS.md appending,
 * translator fallback, token counting, and statistics.
 */

import { getConfig } from "../../src/config.js";
import { createLibreTranslator } from "../../src/translators/libretranslate.js";
import { createOllamaTranslator } from "../../src/translators/ollama.js";
import type { Translator, Tokenizer } from "../../src/types.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RESULTS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "results");

// ─── Ollama generation ──────────────────────────────────────────────

export interface GenerateResult {
  response: string;
  promptTokens: number;
  responseTokens: number;
}

export async function ollamaGenerate(
  prompt: string,
  options: { numPredict?: number; timeoutMs?: number } = {},
): Promise<GenerateResult> {
  const config = getConfig();
  const { numPredict = 300, timeoutMs = 180_000 } = options;

  const resp = await fetch(`${config.ollamaHost}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.ollamaBenchModel,
      prompt,
      stream: false,
      options: { num_predict: numPredict },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!resp.ok) throw new Error(`Ollama generate failed: ${resp.status}`);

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

/**
 * Get Ollama-native token count via a minimal generate call.
 * Used by Phase 1 benchmarks that compare tokenizer implementations.
 */
export async function getOllamaTokenCount(text: string): Promise<number> {
  const config = getConfig();
  try {
    const resp = await fetch(`${config.ollamaHost}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollamaBenchModel,
        prompt: text,
        stream: false,
        options: { num_predict: 1 },
      }),
    });
    if (!resp.ok) return -1;
    const data = (await resp.json()) as { prompt_eval_count?: number };
    return data.prompt_eval_count ?? -1;
  } catch {
    return -1;
  }
}

// ─── Translator with fallback ───────────────────────────────────────

export async function pickTranslator(): Promise<Translator> {
  try {
    const libre = createLibreTranslator();
    await libre.translate("hello", "en", "zh");
    console.log("Using LibreTranslate (dedicated translation engine)\n");
    return libre;
  } catch {
    console.log("LibreTranslate not available, falling back to Ollama\n");
    return createOllamaTranslator();
  }
}

// ─── Token counting ─────────────────────────────────────────────────

export async function countWithAll(
  tokenizers: Tokenizer[],
  text: string,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const tok of tokenizers) {
    counts[tok.name] = await tok.countTokens(text);
  }
  return counts;
}

// ─── COMPARISONS.md appending ───────────────────────────────────────

export function appendToComparisons(markdownSection: string): void {
  const compPath = join(RESULTS_DIR, "COMPARISONS.md");
  const existing = readFileSync(compPath, "utf-8");
  writeFileSync(compPath, existing + markdownSection);
  console.log("\nResults appended to results/COMPARISONS.md");
}

export function today(): string {
  return new Date().toISOString().split("T")[0];
}

// ─── Statistics ─────────────────────────────────────────────────────

export function avg(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function median(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile(arr: number[], pct: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * pct / 100)];
}

// ─── Misc ───────────────────────────────────────────────────────────

export function groupBy<T>(items: T[], keyFn: (item: T) => string): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    const k = keyFn(item);
    (groups[k] ??= []).push(item);
  }
  return groups;
}
