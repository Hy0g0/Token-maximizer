import { getConfig } from "./config.js";
import { withRetry } from "./retry.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  model?: string;
  timeoutMs?: number;
  /** Number of retry attempts on transient failures (default 2). Set to 1 to disable. */
  retries?: number;
}

/**
 * Send a chat completion request to Ollama and return the assistant's text.
 * Shared by LLM compressor, shorthand compressor, and Ollama translator.
 *
 * Retries transient failures (timeouts, ECONNREFUSED, 5xx) with exponential backoff.
 */
export async function ollamaChat(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  const config = getConfig();
  const model = options.model ?? config.ollamaModel;
  const timeout = options.timeoutMs ?? 180_000;
  const attempts = options.retries ?? 2;

  return withRetry(
    async () => {
      const resp = await fetch(`${config.ollamaHost}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, stream: false, messages }),
        signal: AbortSignal.timeout(timeout),
      });

      if (!resp.ok) {
        const body = await resp.text();
        throw new Error(`Ollama chat failed (HTTP ${resp.status}): ${body}`);
      }

      const data = (await resp.json()) as { message: { content: string } };
      return data.message.content.trim();
    },
    { attempts },
  );
}
