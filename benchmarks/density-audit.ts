import { loadCorpus } from "../src/corpus.js";
import { createTiktokenTokenizer } from "../src/tokenizers/tiktoken.js";
import { createOllamaTokenizer } from "../src/tokenizers/ollama.js";
import { printTable, writeResults } from "../src/output.js";
import type { Tokenizer, DensityResult } from "../src/types.js";
import { countWithAll, pickTranslator } from "./lib/shared.js";

const TARGET_LANGS = ["zh", "ko", "ja"];

async function main() {
  console.log("=== Token Density Audit ===\n");

  const corpus = loadCorpus();
  const translator = await pickTranslator();

  const tokenizers: Tokenizer[] = [
    createTiktokenTokenizer("cl100k_base"),
    createTiktokenTokenizer("o200k_base"),
  ];

  // Try to add Ollama tokenizer; skip if Ollama isn't running
  try {
    const ollamaTok = createOllamaTokenizer();
    await ollamaTok.countTokens("test");
    tokenizers.push(ollamaTok);
    console.log(`Ollama tokenizer available (${ollamaTok.name})`);
  } catch {
    console.log(
      "Ollama tokenizer not available (is Ollama running?), continuing with tiktoken only.\n",
    );
  }

  const tokNames = tokenizers.map((t) => t.name);
  const results: DensityResult[] = [];

  for (const entry of corpus) {
    console.log(`\nProcessing: [${entry.category}] ${entry.label}`);

    const enCounts = await countWithAll(tokenizers, entry.text);
    results.push({
      category: entry.category,
      label: entry.label,
      language: "en",
      translatedText: entry.text,
      tokenCounts: enCounts,
      savingsVsEnglish: Object.fromEntries(tokNames.map((n) => [n, 0])),
    });

    for (const lang of TARGET_LANGS) {
      console.log(`  Translating to ${lang}...`);
      const translated = await translator.translate(entry.text, "en", lang);
      const counts = await countWithAll(tokenizers, translated);

      const savings: Record<string, number> = {};
      for (const name of tokNames) {
        const en = enCounts[name];
        const tr = counts[name];
        savings[name] = en > 0 ? Math.round((1 - tr / en) * 100) : 0;
      }

      results.push({
        category: entry.category,
        label: entry.label,
        language: lang,
        translatedText: translated,
        tokenCounts: counts,
        savingsVsEnglish: savings,
      });
    }
  }

  // Print summary table
  console.log("\n\n=== Results ===\n");
  const headers = ["Category", "Prompt", "Lang", ...tokNames, "Savings (avg)"];
  const rows = results.map((r) => {
    const avgSavings =
      tokNames.length > 0
        ? Math.round(
            tokNames.reduce((s, n) => s + r.savingsVsEnglish[n], 0) /
              tokNames.length,
          )
        : 0;

    return [
      r.category,
      r.label.slice(0, 30),
      r.language,
      ...tokNames.map((n) => String(r.tokenCounts[n])),
      r.language === "en" ? "baseline" : `${avgSavings}%`,
    ];
  });

  printTable(headers, rows);
  writeResults("density-audit.json", results);
}

main().catch((err) => {
  console.error("Density audit failed:", err);
  process.exit(1);
});
