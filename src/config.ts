import "dotenv/config";

export interface Config {
  ollamaHost: string;
  /** Small model used by the pipeline for compression/translation (~400MB) */
  ollamaModel: string;
  /** Full model used for benchmarking LLM responses */
  ollamaBenchModel: string;
  ollamaEmbedModel: string;
  libreTranslateUrl: string;
}

let overrides: Partial<Config> = {};

/**
 * Override one or more config values at runtime. Useful for embedding the
 * pipeline in environments that don't read from process.env (e.g. the VS Code
 * extension, where settings come from `workspace.getConfiguration`).
 */
export function setConfig(partial: Partial<Config>): void {
  overrides = { ...overrides, ...partial };
}

/** Reset all runtime overrides — primarily for tests. */
export function resetConfig(): void {
  overrides = {};
}

export function getConfig(): Config {
  return {
    ollamaHost: overrides.ollamaHost ?? process.env.OLLAMA_HOST ?? "http://localhost:11434",
    ollamaModel: overrides.ollamaModel ?? process.env.OLLAMA_MODEL ?? "qwen2.5:0.5b",
    ollamaBenchModel: overrides.ollamaBenchModel ?? process.env.OLLAMA_BENCH_MODEL ?? "qwen2.5",
    ollamaEmbedModel: overrides.ollamaEmbedModel ?? process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text",
    libreTranslateUrl:
      overrides.libreTranslateUrl ?? process.env.LIBRETRANSLATE_URL ?? "http://localhost:5000",
  };
}
