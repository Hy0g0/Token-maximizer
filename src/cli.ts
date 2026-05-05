#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import { readFileSync } from "node:fs";
import { createPipeline, type PipelineOptions } from "./pipeline.js";
import {
  PROMPT_AGGRESSIVE,
  PROMPT_CODE,
  PROMPT_CONSERVATIVE,
  PROMPT_MINIMAL,
} from "./compressor/index.js";
import { runDoctor, formatDoctor } from "./doctor.js";

const PROMPT_MAP: Record<string, string> = {
  code: PROMPT_CODE,
  aggressive: PROMPT_AGGRESSIVE,
  conservative: PROMPT_CONSERVATIVE,
  minimal: PROMPT_MINIMAL,
};

// __TSHRINK_VERSION__ is replaced at bundle time by esbuild --define.
// Falls back to env / "dev" when running via tsx without bundling.
declare const __TSHRINK_VERSION__: string;
const VERSION =
  typeof __TSHRINK_VERSION__ !== "undefined"
    ? __TSHRINK_VERSION__
    : process.env.npm_package_version ?? "dev";

const program = new Command()
  .name("tshrink")
  .description("Optimize LLM prompts — translate to English, compress, save tokens")
  .version(VERSION);

program
  .command("compress", { isDefault: true })
  .description("compress a prompt (default command)")
  .argument("[prompt]", "prompt text to optimize (reads stdin if omitted)")
  .option("-f, --file <path>", "read prompt from a file")
  .option("-s, --strategy <name>", "compression strategy: code, aggressive, conservative, minimal", "code")
  .option("--no-llm", "skip LLM compression (rules only)")
  .option("--no-translate", "skip language translation")
  .option("--no-concise", "skip 'be concise' suffix")
  .option("--shorthand", "enable shorthand abbreviation (off by default)")
  .option("--offline", "shortcut for --no-llm --no-translate (works without Ollama/LibreTranslate)")
  .option("--no-cache", "bypass the in-memory prompt cache")
  .option("-v, --verbose", "show pipeline stages and token counts")
  .option("--json", "output full result as JSON")
  .option("-c, --copy", "copy result to clipboard (macOS/Linux)")
  .action(run);

program
  .command("doctor")
  .description("check Ollama / LibreTranslate / tiktoken health")
  .option("--json", "output as JSON")
  .action(async (opts: Record<string, unknown>) => {
    const results = await runDoctor();
    if (opts.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      process.stdout.write(formatDoctor(results));
    }
    process.exit(results.every((r) => r.ok) ? 0 : 1);
  });

async function readInput(prompt: string | undefined, file: string | undefined): Promise<string> {
  if (file) {
    return readFileSync(file, "utf-8").trim();
  }

  if (prompt) {
    return prompt;
  }

  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks).toString("utf-8").trim();
  }

  program.error("No input provided. Pass a prompt as an argument, pipe via stdin, or use --file.");
  return "";
}

async function run(prompt: string | undefined, opts: Record<string, unknown>) {
  const input = await readInput(prompt, opts.file as string | undefined);

  if (!input) {
    program.error("Empty input.");
    return;
  }

  const strategyName = (opts.strategy as string) ?? "code";
  const systemPrompt = PROMPT_MAP[strategyName];
  if (!systemPrompt) {
    program.error(`Unknown strategy "${strategyName}". Choose: ${Object.keys(PROMPT_MAP).join(", ")}`);
    return;
  }

  const pipeline = createPipeline({
    llmSystemPrompt: systemPrompt,
    minCompressionRatio: 0.25,
  });

  const offline = !!opts.offline;
  const pipelineOpts: PipelineOptions = {
    skipLlm: offline || opts.llm === false,
    skipTranslation: offline || opts.translate === false,
    skipConcise: opts.concise === false,
    skipShorthand: opts.shorthand ? false : undefined,
    noCache: opts.cache === false,
  };

  if (opts.verbose) {
    process.stderr.write(`\n  ⚙️  Strategy: ${strategyName}${offline ? " (offline)" : ""}\n`);
    process.stderr.write(`  📝 Input: ${input.length} chars\n\n`);
  }

  const result = await pipeline.optimize(input, pipelineOpts);

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (opts.verbose) {
    const tokKey = "tiktoken/o200k_base";
    process.stderr.write("  Stage                          │ Tokens (o200k)\n");
    process.stderr.write("  ───────────────────────────────┼───────────────\n");
    for (const stage of result.stages) {
      const name = stage.name.padEnd(32);
      const tok = String(stage.tokenCounts[tokKey]).padStart(6);
      process.stderr.write(`  ${name}│ ${tok}\n`);
    }
    process.stderr.write("  ───────────────────────────────┼───────────────\n");

    const savings = result.totalSavings[tokKey];
    const lang = result.detectedLang.language;
    const cached = result.cacheHit ? "  💾 cache hit" : "";
    process.stderr.write(`  🌍 Detected: ${lang}  💰 Savings: ${savings}%${cached}\n`);

    if (result.rulesApplied.length > 0) {
      process.stderr.write(`  ✂️  Rules: ${result.rulesApplied.join(", ")}\n`);
    }
    if (result.warnings.length > 0) {
      process.stderr.write(`  ⚠️  Warnings:\n`);
      for (const w of result.warnings) {
        process.stderr.write(`     - ${w}\n`);
      }
    }
    process.stderr.write("\n");
  } else if (result.warnings.length > 0) {
    for (const w of result.warnings) {
      process.stderr.write(`⚠️  ${w}\n`);
    }
  }

  process.stdout.write(result.final);

  if (opts.copy) {
    try {
      const { execSync } = await import("node:child_process");
      const cmd = process.platform === "darwin" ? "pbcopy" : "xclip -selection clipboard";
      execSync(cmd, { input: result.final });
      if (opts.verbose) {
        process.stderr.write("  📋 Copied to clipboard.\n\n");
      }
    } catch {
      process.stderr.write("  ⚠️  Clipboard copy failed (pbcopy/xclip not available).\n\n");
    }
  }

  if (process.stdout.isTTY && !opts.json) {
    process.stdout.write("\n");
  }
}

program.parse();
