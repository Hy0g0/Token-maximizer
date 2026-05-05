import { getConfig } from "./config.js";
import { createTiktokenTokenizer } from "./tokenizers/tiktoken.js";

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
  latencyMs?: number;
}

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - start };
}

async function checkOllama(): Promise<CheckResult> {
  const config = getConfig();
  try {
    const { value, ms } = await timed(async () => {
      const resp = await fetch(`${config.ollamaHost}/api/tags`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return (await resp.json()) as { models: Array<{ name: string }> };
    });
    const models = value.models.map((m) => m.name);
    const hasModel = models.includes(config.ollamaModel);
    return {
      name: `Ollama (${config.ollamaHost})`,
      ok: true,
      detail: hasModel
        ? `${models.length} models, '${config.ollamaModel}' available`
        : `${models.length} models, '${config.ollamaModel}' NOT pulled — run \`ollama pull ${config.ollamaModel}\``,
      latencyMs: ms,
    };
  } catch (err) {
    return {
      name: `Ollama (${config.ollamaHost})`,
      ok: false,
      detail: `unreachable: ${(err as Error).message}. Pipeline LLM stage will be skipped.`,
    };
  }
}

async function checkLibreTranslate(): Promise<CheckResult> {
  const config = getConfig();
  try {
    const { value, ms } = await timed(async () => {
      const resp = await fetch(`${config.libreTranslateUrl}/languages`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return (await resp.json()) as Array<{ code: string }>;
    });
    return {
      name: `LibreTranslate (${config.libreTranslateUrl})`,
      ok: true,
      detail: `${value.length} languages available`,
      latencyMs: ms,
    };
  } catch (err) {
    return {
      name: `LibreTranslate (${config.libreTranslateUrl})`,
      ok: false,
      detail: `unreachable: ${(err as Error).message}. Pipeline translation stage will be skipped.`,
    };
  }
}

async function checkTiktoken(): Promise<CheckResult> {
  try {
    const { ms } = await timed(async () => {
      const tok = createTiktokenTokenizer("o200k_base");
      return tok.countTokens("hello world");
    });
    return {
      name: "tiktoken (o200k_base)",
      ok: true,
      detail: "WASM tokenizer ready",
      latencyMs: ms,
    };
  } catch (err) {
    return {
      name: "tiktoken (o200k_base)",
      ok: false,
      detail: `failed: ${(err as Error).message}`,
    };
  }
}

export async function runDoctor(): Promise<CheckResult[]> {
  return Promise.all([checkTiktoken(), checkOllama(), checkLibreTranslate()]);
}

export function formatDoctor(results: CheckResult[]): string {
  const lines: string[] = ["", "🩺 TokenMaximizer doctor", ""];
  for (const r of results) {
    const icon = r.ok ? "✅" : "❌";
    const lat = r.latencyMs !== undefined ? ` (${r.latencyMs}ms)` : "";
    lines.push(`  ${icon} ${r.name}${lat}`);
    lines.push(`     ${r.detail}`);
  }
  lines.push("");
  const okCount = results.filter((r) => r.ok).length;
  lines.push(`  ${okCount}/${results.length} checks passed.`);
  if (okCount < results.length) {
    lines.push(
      `  Pipeline still works — failed services degrade gracefully (their stages get skipped with a warning).`,
    );
  }
  lines.push("");
  return lines.join("\n");
}
