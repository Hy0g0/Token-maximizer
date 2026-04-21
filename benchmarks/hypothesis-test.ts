/**
 * Core hypothesis test: Does Chinese encode the same information in fewer tokens?
 *
 * Measures across multiple dimensions:
 * 1. Tiktoken (OpenAI) token counts — what you'd actually be billed
 * 2. Ollama native token counts — via prompt_eval_count from /api/generate
 * 3. Character & word efficiency metrics
 */

import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";
import { createLibreTranslator } from "../src/translators/libretranslate.js";
import { getConfig } from "../src/config.js";
import { printTable, writeResults } from "../src/output.js";

const SAMPLES = [
  "Refactor the following function by extracting the validation logic into a separate helper method. Ensure the extracted method is reusable and has proper error handling.",
  "I have a race condition in my Node.js application. Two concurrent requests are reading and writing to the same database row. How do I fix this?",
  "Explain quantum computing to someone with a basic understanding of classical computing. Cover qubits, superposition, entanglement, and quantum gates.",
  "Compare capitalism, socialism, and mixed economies. Discuss the role of government, private ownership, market mechanisms, and wealth distribution.",
  "Write a compelling product description for premium wireless noise-canceling headphones designed for audiophiles. Highlight the battery life, spatial audio, and leather cushions.",
  "The quick brown fox jumps over the lazy dog. This sentence contains every letter of the English alphabet and is commonly used for testing.",
  "Design a RESTful API for a task management application with CRUD operations, pagination, filtering, and proper HTTP status codes.",
  "What are the most effective strategies for mitigating climate change at both individual and systemic levels? Discuss renewable energy, carbon capture, and policy mechanisms.",
];

interface TestResult {
  original: string;
  translated: string;
  enChars: number;
  zhChars: number;
  enWords: number;
  tiktokenCl100k: { en: number; zh: number; savings: number };
  tiktokenO200k: { en: number; zh: number; savings: number };
  ollamaNative: { en: number; zh: number; savings: number } | null;
  charsPerTokenEn: number;
  charsPerTokenZh: number;
}

async function getOllamaTokenCount(text: string): Promise<number> {
  const config = getConfig();
  try {
    const resp = await fetch(`${config.ollamaHost}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollamaBenchModel,
        prompt: text,
        stream: false,
        options: { num_predict: 1 },
      }),
    });
    if (!resp.ok) return -1;
    const data = (await resp.json()) as { prompt_eval_count?: number };
    return data.prompt_eval_count ?? -1;
  } catch {
    return -1;
  }
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║     HYPOTHESIS TEST: Is Chinese more token-dense?      ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  const translator = createLibreTranslator();
  const cl100k = createTiktokenTokenizer("cl100k_base");
  const o200k = createTiktokenTokenizer("o200k_base");

  const results: TestResult[] = [];
  let ollamaAvailable = true;

  // Test Ollama availability
  const testCount = await getOllamaTokenCount("test");
  if (testCount < 0) {
    console.log("⚠ Ollama not available, skipping native tokenizer comparison\n");
    ollamaAvailable = false;
  } else {
    console.log("✓ Ollama available for native tokenizer comparison\n");
  }

  for (let i = 0; i < SAMPLES.length; i++) {
    const en = SAMPLES[i];
    console.log(`[${i + 1}/${SAMPLES.length}] Processing: "${en.slice(0, 50)}..."`);

    const zh = await translator.translate(en, "en", "zh");
    console.log(`  EN: ${en.slice(0, 60)}...`);
    console.log(`  ZH: ${zh.slice(0, 60)}...`);

    const enCl100k = await cl100k.countTokens(en);
    const zhCl100k = await cl100k.countTokens(zh);
    const enO200k = await o200k.countTokens(en);
    const zhO200k = await o200k.countTokens(zh);

    let ollamaNative: TestResult["ollamaNative"] = null;
    if (ollamaAvailable) {
      const enOllama = await getOllamaTokenCount(en);
      const zhOllama = await getOllamaTokenCount(zh);
      if (enOllama > 0 && zhOllama > 0) {
        ollamaNative = {
          en: enOllama,
          zh: zhOllama,
          savings: Math.round((1 - zhOllama / enOllama) * 100),
        };
        console.log(`  Ollama native: EN=${enOllama} ZH=${zhOllama} (${ollamaNative.savings}%)`);
      }
    }

    const enChars = en.length;
    const zhChars = zh.length;
    const enWords = en.split(/\s+/).length;

    results.push({
      original: en,
      translated: zh,
      enChars,
      zhChars,
      enWords,
      tiktokenCl100k: {
        en: enCl100k,
        zh: zhCl100k,
        savings: Math.round((1 - zhCl100k / enCl100k) * 100),
      },
      tiktokenO200k: {
        en: enO200k,
        zh: zhO200k,
        savings: Math.round((1 - zhO200k / enO200k) * 100),
      },
      ollamaNative,
      charsPerTokenEn: +(enChars / enO200k).toFixed(1),
      charsPerTokenZh: +(zhChars / zhO200k).toFixed(1),
    });
  }

  // === RESULTS ===
  console.log("\n\n" + "=".repeat(70));
  console.log("RESULTS");
  console.log("=".repeat(70));

  // Table 1: Token counts side by side
  console.log("\n--- Token Counts (EN vs ZH) ---\n");
  const tokHeaders = [
    "Sample",
    "cl100k EN",
    "cl100k ZH",
    "cl100k %",
    "o200k EN",
    "o200k ZH",
    "o200k %",
    ...(ollamaAvailable ? ["qwen EN", "qwen ZH", "qwen %"] : []),
  ];
  const tokRows = results.map((r, i) => [
    `#${i + 1}`,
    String(r.tiktokenCl100k.en),
    String(r.tiktokenCl100k.zh),
    `${r.tiktokenCl100k.savings}%`,
    String(r.tiktokenO200k.en),
    String(r.tiktokenO200k.zh),
    `${r.tiktokenO200k.savings}%`,
    ...(r.ollamaNative
      ? [String(r.ollamaNative.en), String(r.ollamaNative.zh), `${r.ollamaNative.savings}%`]
      : ollamaAvailable
        ? ["–", "–", "–"]
        : []),
  ]);
  printTable(tokHeaders, tokRows);

  // Table 2: Character efficiency
  console.log("\n--- Character Efficiency ---\n");
  const charHeaders = ["Sample", "EN chars", "ZH chars", "Char reduction", "EN chars/tok", "ZH chars/tok"];
  const charRows = results.map((r, i) => [
    `#${i + 1}`,
    String(r.enChars),
    String(r.zhChars),
    `${Math.round((1 - r.zhChars / r.enChars) * 100)}%`,
    String(r.charsPerTokenEn),
    String(r.charsPerTokenZh),
  ]);
  printTable(charHeaders, charRows);

  // Aggregated stats
  console.log("\n--- Aggregate Summary ---\n");

  const avgCl100k = Math.round(
    results.reduce((s, r) => s + r.tiktokenCl100k.savings, 0) / results.length,
  );
  const avgO200k = Math.round(
    results.reduce((s, r) => s + r.tiktokenO200k.savings, 0) / results.length,
  );
  const avgCharReduction = Math.round(
    results.reduce((s, r) => s + (1 - r.zhChars / r.enChars) * 100, 0) / results.length,
  );
  const avgCharsPerTokEn = +(
    results.reduce((s, r) => s + r.charsPerTokenEn, 0) / results.length
  ).toFixed(1);
  const avgCharsPerTokZh = +(
    results.reduce((s, r) => s + r.charsPerTokenZh, 0) / results.length
  ).toFixed(1);

  const summaryRows: string[][] = [
    ["Character reduction (ZH vs EN)", `${avgCharReduction}%`],
    ["Token savings — cl100k_base (GPT-4)", `${avgCl100k}%`],
    ["Token savings — o200k_base (GPT-4o)", `${avgO200k}%`],
    ["Avg chars/token — English (o200k)", String(avgCharsPerTokEn)],
    ["Avg chars/token — Chinese (o200k)", String(avgCharsPerTokZh)],
  ];

  if (ollamaAvailable) {
    const ollamaResults = results.filter((r) => r.ollamaNative);
    if (ollamaResults.length > 0) {
      const avgOllama = Math.round(
        ollamaResults.reduce((s, r) => s + r.ollamaNative!.savings, 0) / ollamaResults.length,
      );
      summaryRows.push(["Token savings — qwen2.5 native", `${avgOllama}%`]);
    }
  }

  printTable(["Metric", "Value"], summaryRows);

  // Verdict
  console.log("\n" + "=".repeat(70));
  console.log("VERDICT");
  console.log("=".repeat(70));

  console.log(`\nChinese text uses ~${avgCharReduction}% fewer characters for the same meaning.`);

  if (avgO200k > 0) {
    console.log(`\n✅ Chinese SAVES ${avgO200k}% tokens with OpenAI's o200k tokenizer.`);
    console.log("   The hypothesis holds: Chinese is more token-dense for OpenAI billing.");
  } else if (avgO200k > -15) {
    console.log(`\n⚠️  Chinese costs ~${Math.abs(avgO200k)}% MORE tokens with OpenAI's o200k tokenizer.`);
    console.log("   The savings are marginal/negative — the tokenizer's English optimization");
    console.log("   offsets the character-level density of Chinese.");
  } else {
    console.log(`\n❌ Chinese costs ${Math.abs(avgO200k)}% MORE tokens with OpenAI's o200k tokenizer.`);
    console.log("   The tokenizer's English optimization outweighs Chinese character density.");
  }

  const ollamaResults = results.filter((r) => r.ollamaNative);
  if (ollamaResults.length > 0) {
    const avgOllama = Math.round(
      ollamaResults.reduce((s, r) => s + r.ollamaNative!.savings, 0) / ollamaResults.length,
    );
    if (avgOllama > 0) {
      console.log(`\n✅ Chinese SAVES ${avgOllama}% tokens with qwen2.5's native tokenizer.`);
      console.log("   For models with multilingual tokenizers, Chinese compression works.");
    } else {
      console.log(`\n⚠️  Chinese costs ~${Math.abs(avgOllama)}% MORE tokens even with qwen2.5's tokenizer.`);
    }
  }

  console.log("\n" + "=".repeat(70) + "\n");

  writeResults("hypothesis-test.json", {
    results,
    summary: {
      avgCharReduction: `${avgCharReduction}%`,
      avgTokenSavingsCl100k: `${avgCl100k}%`,
      avgTokenSavingsO200k: `${avgO200k}%`,
      avgCharsPerTokenEn: avgCharsPerTokEn,
      avgCharsPerTokenZh: avgCharsPerTokZh,
      avgTokenSavingsOllama:
        ollamaResults.length > 0
          ? `${Math.round(ollamaResults.reduce((s, r) => s + r.ollamaNative!.savings, 0) / ollamaResults.length)}%`
          : "N/A",
    },
  });
}

main().catch((err) => {
  console.error("Hypothesis test failed:", err);
  process.exit(1);
});
