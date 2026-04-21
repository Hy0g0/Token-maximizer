import type { Tokenizer } from "../types.js";
import { getConfig } from "../config.js";

export function createOllamaTokenizer(model?: string): Tokenizer {
  const config = getConfig();
  const resolvedModel = model ?? config.ollamaBenchModel;

  return {
    name: `ollama/${resolvedModel}`,

    async countTokens(text: string): Promise<number> {
      const resp = await fetch(`${config.ollamaHost}/api/tokenize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: resolvedModel, content: text }),
      });

      if (!resp.ok) {
        throw new Error(
          `Ollama tokenize failed (${resp.status}): ${await resp.text()}`,
        );
      }

      const data = (await resp.json()) as { tokens: number[] };
      return data.tokens.length;
    },
  };
}
