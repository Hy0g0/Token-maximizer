import { getConfig } from "./config.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  model?: string;
  timeoutMs?: number;
}

/**
 * Send a chat completion request to Ollama and return the assistant's text.
 * Shared by LLM compressor, shorthand compressor, and Ollama translator.
 */
export async function ollamaChat(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  const config = getConfig();
  const model = options.model ?? config.ollamaModel;
  const timeout = options.timeoutMs ?? 180_000;

  const resp = await fetch(`${config.ollamaHost}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, stream: false, messages }),
    signal: AbortSignal.timeout(timeout),
  });

  if (!resp.ok) {
    throw new Error(`Ollama chat failed (${resp.status}): ${await resp.text()}`);
  }

  const data = (await resp.json()) as { message: { content: string } };
  return data.message.content.trim();
}
