/**
 * Multi-language token density scan.
 * Translates English prompts into 11 languages and measures which
 * language (if any) uses fewer tokens than English.
 */

import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";
import { getConfig } from "../src/config.js";
import { printTable, writeResults } from "../src/output.js";

const LIBRE_LANG_MAP: Record<string, string> = {
  zh: "zh-Hans",
};

const LANGUAGES: Record<string, string> = {
  en: "English",
  zh: "Chinese",
  ko: "Korean",
  ja: "Japanese",
  fr: "French",
  de: "German",
  es: "Spanish",
  pt: "Portuguese",
  ru: "Russian",
  ar: "Arabic",
  hi: "Hindi",
  tr: "Turkish",
};

const SAMPLES = [
  "Refactor the following function by extracting the validation logic into a separate helper method. Ensure the extracted method is reusable and has proper error handling.",
  "I have a race condition in my Node.js application. Two concurrent requests are reading and writing to the same database row. How do I fix this?",
  "Explain quantum computing to someone with a basic understanding of classical computing. Cover qubits, superposition, entanglement, and quantum gates.",
  "Compare capitalism, socialism, and mixed economies. Discuss the role of government, private ownership, market mechanisms, and wealth distribution.",
  "Write a compelling product description for premium wireless noise-canceling headphones designed for audiophiles. Highlight the battery life, spatial audio, and leather cushions.",
  "Design a RESTful API for a task management application with CRUD operations, pagination, filtering, and proper HTTP status codes.",
  "What are the most effective strategies for mitigating climate change at both individual and systemic levels? Discuss renewable energy, carbon capture, and policy mechanisms.",
  "The database migration failed because the foreign key constraint references a table that was renamed in a previous migration. Roll back and fix the dependency order.",
];

async function translate(text: string, from: string, to: string): Promise<string> {
  const config = getConfig();
  const resp = await fetch(`${config.libreTranslateUrl}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      q: text,
      source: LIBRE_LANG_MAP[from] ?? from,
      target: LIBRE_LANG_MAP[to] ?? to,
      format: "text",
    }),
  });
  if (!resp.ok) throw new Error(`Translation failed: ${resp.status}`);
  const data = (await resp.json()) as { translatedText: string };
  return data.translatedText;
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

interface LangResult {
  lang: string;
  langName: string;
  avgTokensCl100k: number;
  avgTokensO200k: number;
  avgTokensQwen: number | null;
  savingsCl100k: number;
  savingsO200k: number;
  savingsQwen: number | null;
  avgChars: number;
  avgCharsPerToken: number;
}

async function main() {
  console.log("╔══════════════════════════════════════════════════════════════╗");
  console.log("║  LANGUAGE SCAN: Which language is most token-efficient?    ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");

  const cl100k = createTiktokenTokenizer("cl100k_base");
  const o200k = createTiktokenTokenizer("o200k_base");

  let ollamaAvailable = true;
  const testCount = await getOllamaTokenCount("test");
  if (testCount < 0) {
    console.log("⚠ Ollama not available, skipping native tokenizer\n");
    ollamaAvailable = false;
  }

  const targetLangs = Object.keys(LANGUAGES).filter((l) => l !== "en");

  // Collect per-sample, per-language data
  const data: Record<string, { tokens100k: number[]; tokens200k: number[]; tokensQwen: number[]; chars: number[] }> = {};
  for (const lang of Object.keys(LANGUAGES)) {
    data[lang] = { tokens100k: [], tokens200k: [], tokensQwen: [], chars: [] };
  }

  for (let i = 0; i < SAMPLES.length; i++) {
    const en = SAMPLES[i];
    console.log(`\n[${i + 1}/${SAMPLES.length}] "${en.slice(0, 55)}..."`);

    const enTok100k = await cl100k.countTokens(en);
    const enTok200k = await o200k.countTokens(en);
    data["en"].tokens100k.push(enTok100k);
    data["en"].tokens200k.push(enTok200k);
    data["en"].chars.push(en.length);

    if (ollamaAvailable) {
      data["en"].tokensQwen.push(await getOllamaTokenCount(en));
    }

    for (const lang of targetLangs) {
      try {
        const translated = await translate(en, "en", lang);
        const tok100k = await cl100k.countTokens(translated);
        const tok200k = await o200k.countTokens(translated);
        data[lang].tokens100k.push(tok100k);
        data[lang].tokens200k.push(tok200k);
        data[lang].chars.push(translated.length);

        if (ollamaAvailable) {
          data[lang].tokensQwen.push(await getOllamaTokenCount(translated));
        }

        console.log(`  ${LANGUAGES[lang].padEnd(12)} ${tok200k} tok (o200k) | ${translated.length} chars`);
      } catch (err) {
        console.log(`  ${LANGUAGES[lang].padEnd(12)} FAILED: ${err}`);
      }
    }
  }

  // Compute averages
  const avg = (arr: number[]) => arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
  const enAvg100k = avg(data["en"].tokens100k);
  const enAvg200k = avg(data["en"].tokens200k);
  const enAvgQwen = data["en"].tokensQwen.length > 0 ? avg(data["en"].tokensQwen) : null;

  const results: LangResult[] = Object.entries(LANGUAGES).map(([lang, name]) => {
    const d = data[lang];
    const avg100k = avg(d.tokens100k);
    const avg200k = avg(d.tokens200k);
    const avgQwen = d.tokensQwen.length > 0 ? avg(d.tokensQwen) : null;
    const avgChars = avg(d.chars);
    return {
      lang,
      langName: name,
      avgTokensCl100k: avg100k,
      avgTokensO200k: avg200k,
      avgTokensQwen: avgQwen,
      savingsCl100k: enAvg100k > 0 ? Math.round((1 - avg100k / enAvg100k) * 100) : 0,
      savingsO200k: enAvg200k > 0 ? Math.round((1 - avg200k / enAvg200k) * 100) : 0,
      savingsQwen: enAvgQwen && avgQwen ? Math.round((1 - avgQwen / enAvgQwen) * 100) : null,
      avgChars,
      avgCharsPerToken: avg200k > 0 ? +(avgChars / avg200k).toFixed(1) : 0,
    };
  });

  // Sort by o200k savings (best first)
  const sorted = [...results].sort((a, b) => b.savingsO200k - a.savingsO200k);

  console.log("\n\n" + "=".repeat(75));
  console.log("RANKING: Token efficiency vs English (sorted by o200k savings)");
  console.log("=".repeat(75) + "\n");

  const headers = [
    "Rank",
    "Language",
    "Avg tok (cl100k)",
    "Savings (cl100k)",
    "Avg tok (o200k)",
    "Savings (o200k)",
    ...(ollamaAvailable ? ["Avg tok (qwen)", "Savings (qwen)"] : []),
    "Avg chars",
    "Chars/tok",
  ];

  const rows = sorted.map((r, i) => [
    `#${i + 1}`,
    `${r.langName} (${r.lang})`,
    String(r.avgTokensCl100k),
    `${r.savingsCl100k}%`,
    String(r.avgTokensO200k),
    `${r.savingsO200k}%`,
    ...(ollamaAvailable
      ? [r.avgTokensQwen !== null ? String(r.avgTokensQwen) : "–", r.savingsQwen !== null ? `${r.savingsQwen}%` : "–"]
      : []),
    String(r.avgChars),
    String(r.avgCharsPerToken),
  ]);

  printTable(headers, rows);

  // Highlight winners
  const best200k = sorted[0];
  const bestQwen = ollamaAvailable
    ? [...results].filter((r) => r.savingsQwen !== null).sort((a, b) => b.savingsQwen! - a.savingsQwen!)[0]
    : null;

  console.log("\n" + "=".repeat(75));
  console.log("FINDINGS");
  console.log("=".repeat(75));

  if (best200k.savingsO200k > 0) {
    console.log(`\n✅ ${best200k.langName} saves ${best200k.savingsO200k}% tokens vs English (o200k).`);
  } else if (best200k.lang === "en") {
    console.log("\n❌ English is already the most token-efficient language for OpenAI's tokenizer.");
  } else {
    console.log(`\n⚠️  ${best200k.langName} is closest but still ${Math.abs(best200k.savingsO200k)}% more expensive than English (o200k).`);
  }

  if (bestQwen && bestQwen.savingsQwen !== null) {
    if (bestQwen.savingsQwen > 0) {
      console.log(`✅ ${bestQwen.langName} saves ${bestQwen.savingsQwen}% tokens vs English (qwen2.5 native).`);
    } else if (bestQwen.lang === "en") {
      console.log("❌ English is already the most token-efficient for qwen2.5's tokenizer too.");
    }
  }

  // Find languages that BEAT English on any tokenizer
  const winners = results.filter(
    (r) => r.lang !== "en" && (r.savingsO200k > 0 || (r.savingsQwen !== null && r.savingsQwen > 0)),
  );
  if (winners.length > 0) {
    console.log(`\n🏆 Languages that beat English: ${winners.map((w) => `${w.langName} (${w.savingsO200k}% o200k)`).join(", ")}`);
  } else {
    console.log("\nNo language tested beats English on token efficiency.");
  }

  console.log("\n" + "=".repeat(75) + "\n");

  writeResults("language-scan.json", { ranking: sorted });
}

main().catch((err) => {
  console.error("Language scan failed:", err);
  process.exit(1);
});
