import { encoding_for_model, type TiktokenModel } from "tiktoken";
import type { Tokenizer } from "../types.js";

const ENCODING_MAP: Record<string, TiktokenModel> = {
  cl100k_base: "gpt-4",
  o200k_base: "gpt-4o",
};

export function createTiktokenTokenizer(encoding: string): Tokenizer {
  const model = ENCODING_MAP[encoding];
  if (!model) {
    throw new Error(
      `Unknown encoding "${encoding}". Supported: ${Object.keys(ENCODING_MAP).join(", ")}`,
    );
  }

  const enc = encoding_for_model(model);

  return {
    name: `tiktoken/${encoding}`,

    async countTokens(text: string): Promise<number> {
      const tokens = enc.encode(text);
      return tokens.length;
    },
  };
}
