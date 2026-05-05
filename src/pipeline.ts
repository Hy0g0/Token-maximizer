import { detectLanguage, type DetectResult } from "./detector.js";
import { createLibreTranslator } from "./translators/libretranslate.js";
import { createOllamaTranslator } from "./translators/ollama.js";
import {
  createRulesCompressor,
  createLlmCompressor,
  createShorthandCompressor,
  PROMPT_CODE,
} from "./compressor/index.js";
import { createTiktokenTokenizer } from "./tokenizers/tiktoken.js";
import type { Translator, Tokenizer } from "./types.js";
import { LRUCache, cacheKey } from "./cache.js";

export interface PipelineOptions {
  skipLlm?: boolean;
  skipShorthand?: boolean;
  skipTranslation?: boolean;
  skipConcise?: boolean;
  /** Bypass the in-memory cache for this call. */
  noCache?: boolean;
}

export interface PipelineConfig {
  llmSystemPrompt?: string;
  /** Minimum ratio of compressed/original tokens (0-1). Below this, LLM result is rejected. Default: 0.25 */
  minCompressionRatio?: number;
  /** Suffix appended to the final prompt to request concise LLM output. Set to empty string to disable. */
  conciseSuffix?: string;
  /** LRU cache capacity (set to 0 to disable). Default: 256 */
  cacheCapacity?: number;
}

const DEFAULT_CONCISE_SUFFIX = "\n\nBe concise.";

export interface PipelineStage {
  name: string;
  text: string;
  tokenCounts: Record<string, number>;
}

export interface PipelineResult {
  original: string;
  detectedLang: DetectResult;
  stages: PipelineStage[];
  final: string;
  totalSavings: Record<string, number>;
  rulesApplied: string[];
  /** Warnings emitted by the pipeline (e.g. service unreachable, stage skipped). */
  warnings: string[];
  /** True if this result was served from the in-memory cache. */
  cacheHit: boolean;
}

async function countTokens(
  tokenizers: Tokenizer[],
  text: string,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const tok of tokenizers) {
    counts[tok.name] = await tok.countTokens(text);
  }
  return counts;
}

export function createPipeline(config?: PipelineConfig) {
  const tokenizers: Tokenizer[] = [
    createTiktokenTokenizer("cl100k_base"),
    createTiktokenTokenizer("o200k_base"),
  ];

  // Lazy translator selection — probe LibreTranslate on first use so a missing
  // service doesn't cost us a network roundtrip when skipTranslation is true.
  let translator: Translator | undefined;
  let translatorProbe: Promise<Translator> | undefined;
  function getTranslator(): Promise<Translator> {
    if (translator) return Promise.resolve(translator);
    translatorProbe ??= (async () => {
      const libre = createLibreTranslator();
      try {
        await libre.translate("test", "en", "fr");
        translator = libre;
      } catch {
        translator = createOllamaTranslator();
      }
      return translator;
    })();
    return translatorProbe;
  }

  const rulesCompressor = createRulesCompressor();
  const llmCompressor = createLlmCompressor(undefined, config?.llmSystemPrompt ?? PROMPT_CODE);
  const shorthandCompressor = createShorthandCompressor();

  const cacheCap = config?.cacheCapacity ?? 256;
  const cache = cacheCap > 0 ? new LRUCache<PipelineResult>(cacheCap) : undefined;

  return {
    cache,

    async optimize(
      text: string,
      options: PipelineOptions = {},
    ): Promise<PipelineResult> {
      // Cache lookup keyed by input + every option that influences the output.
      const fingerprint = {
        skipLlm: !!options.skipLlm,
        skipShorthand: options.skipShorthand ?? true,
        skipTranslation: !!options.skipTranslation,
        skipConcise: !!options.skipConcise,
        prompt: config?.llmSystemPrompt ?? "default",
        suffix: config?.conciseSuffix ?? DEFAULT_CONCISE_SUFFIX,
        floor: config?.minCompressionRatio ?? 0.25,
      };
      const key = cache && !options.noCache ? cacheKey(text, fingerprint) : undefined;
      if (cache && key) {
        const hit = cache.get(key);
        if (hit) return { ...hit, cacheHit: true };
      }

      const stages: PipelineStage[] = [];
      const tokNames = tokenizers.map((t) => t.name);
      const warnings: string[] = [];

      // Stage 0: Original
      const originalCounts = await countTokens(tokenizers, text);
      stages.push({ name: "original", text, tokenCounts: originalCounts });

      let current = text;

      // Stage 1: Detect & translate to English (skipped entirely if skipTranslation)
      let detected: DetectResult = { language: "en", confidence: 0 };
      if (!options.skipTranslation) {
        try {
          detected = await detectLanguage(text);
        } catch (err) {
          warnings.push(`language-detect skipped: ${(err as Error).message}`);
        }
      }
      if (!options.skipTranslation && detected.language !== "en") {
        try {
          const t = await getTranslator();
          const translated = await t.translate(text, detected.language, "en");
          const translatedCounts = await countTokens(tokenizers, translated);
          stages.push({
            name: `translated (${detected.language}→en)`,
            text: translated,
            tokenCounts: translatedCounts,
          });
          current = translated;
        } catch (err) {
          warnings.push(`translation skipped: ${(err as Error).message}`);
        }
      }

      // Stage 2: Rule-based compression (always safe — pure JS, no network)
      const ruleResult = await rulesCompressor.compress(current);
      const ruleCounts = await countTokens(tokenizers, ruleResult.text);
      stages.push({
        name: "rule-compressed",
        text: ruleResult.text,
        tokenCounts: ruleCounts,
      });
      current = ruleResult.text;

      // Stage 3: LLM compression (optional, with safety floor + degradation)
      if (!options.skipLlm) {
        try {
          const llmResult = await llmCompressor.compress(current);
          const llmCounts = await countTokens(tokenizers, llmResult.text);
          const tok0 = tokNames[0];
          const origTok = originalCounts[tok0];
          const llmTok = llmCounts[tok0];
          const ratio = origTok > 0 ? llmTok / origTok : 1;
          const minRatio = config?.minCompressionRatio ?? 0.25;

          if (ratio >= minRatio && llmTok < stages[stages.length - 1].tokenCounts[tok0]) {
            stages.push({
              name: "llm-compressed",
              text: llmResult.text,
              tokenCounts: llmCounts,
            });
            current = llmResult.text;
          } else {
            const prevCounts = stages[stages.length - 1].tokenCounts;
            const reason = ratio < minRatio
              ? `too aggressive, ${Math.round(ratio * 100)}% < ${Math.round(minRatio * 100)}% floor`
              : "no gain";
            stages.push({
              name: `llm-compressed (skipped: ${reason})`,
              text: current,
              tokenCounts: prevCounts,
            });
          }
        } catch (err) {
          warnings.push(`llm-compression skipped: ${(err as Error).message}`);
        }
      }

      // Stage 4: Shorthand abbreviation (off by default)
      if (!(options.skipShorthand ?? true)) {
        try {
          const shortResult = await shorthandCompressor.compress(current);
          const shortCounts = await countTokens(tokenizers, shortResult.text);
          const prevCounts = stages[stages.length - 1].tokenCounts;
          const tok0 = tokNames[0];
          if (shortCounts[tok0] < prevCounts[tok0]) {
            stages.push({
              name: "shorthand",
              text: shortResult.text,
              tokenCounts: shortCounts,
            });
            current = shortResult.text;
          } else {
            stages.push({
              name: "shorthand (skipped, no gain)",
              text: current,
              tokenCounts: prevCounts,
            });
          }
        } catch (err) {
          warnings.push(`shorthand skipped: ${(err as Error).message}`);
        }
      }

      // Stage 5: "Be concise" suffix (on by default, never fails)
      if (!options.skipConcise) {
        const suffix = config?.conciseSuffix ?? DEFAULT_CONCISE_SUFFIX;
        if (suffix) {
          const conciseText = current + suffix;
          const conciseCounts = await countTokens(tokenizers, conciseText);
          stages.push({
            name: "concise-suffix",
            text: conciseText,
            tokenCounts: conciseCounts,
          });
          current = conciseText;
        }
      }

      // Compute total savings
      const finalCounts = stages[stages.length - 1].tokenCounts;
      const totalSavings: Record<string, number> = {};
      for (const name of tokNames) {
        const orig = originalCounts[name];
        const fin = finalCounts[name];
        totalSavings[name] = orig > 0 ? Math.round((1 - fin / orig) * 100) : 0;
      }

      const result: PipelineResult = {
        original: text,
        detectedLang: detected,
        stages,
        final: current,
        totalSavings,
        rulesApplied: ruleResult.removals,
        warnings,
        cacheHit: false,
      };

      if (cache && key) cache.set(key, result);
      return result;
    },
  };
}
