import type { Embedder } from "../types.js";
import { getConfig } from "../config.js";

export function createOllamaEmbedder(model?: string): Embedder {
  const config = getConfig();
  const resolvedModel = model ?? config.ollamaEmbedModel;

  return {
    name: `ollama/${resolvedModel}`,

    async embed(text: string): Promise<number[]> {
      const resp = await fetch(`${config.ollamaHost}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: resolvedModel, input: text }),
      });

      if (!resp.ok) {
        throw new Error(
          `Ollama embed failed (${resp.status}): ${await resp.text()}`,
        );
      }

      const data = (await resp.json()) as { embeddings: number[][] };
      return data.embeddings[0];
    },
  };
}
