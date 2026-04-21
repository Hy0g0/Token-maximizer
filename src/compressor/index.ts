export interface CompressResult {
  text: string;
  removals: string[];
}

export interface Compressor {
  name: string;
  compress(text: string): Promise<CompressResult>;
}

export { createRulesCompressor } from "./rules.js";
export { createLlmCompressor, PROMPT_AGGRESSIVE, PROMPT_CONSERVATIVE, PROMPT_CODE, PROMPT_MINIMAL } from "./llm.js";
export { createShorthandCompressor } from "./shorthand.js";
