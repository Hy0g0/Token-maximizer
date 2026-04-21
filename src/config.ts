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

export function getConfig(): Config {
  return {
    ollamaHost: process.env.OLLAMA_HOST ?? "http://localhost:11434",
    ollamaModel: process.env.OLLAMA_MODEL ?? "qwen2.5:0.5b",
    ollamaBenchModel: process.env.OLLAMA_BENCH_MODEL ?? "qwen2.5",
    ollamaEmbedModel: process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text",
    libreTranslateUrl:
      process.env.LIBRETRANSLATE_URL ?? "http://localhost:5000",
  };
}
