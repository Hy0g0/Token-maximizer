import { loadCorpus } from "../src/corpus.js";
import { createOllamaTranslator } from "../src/translators/ollama.js";
import { createLibreTranslator } from "../src/translators/libretranslate.js";
import { createOllamaEmbedder } from "../src/embeddings/ollama.js";
import { cosineSimilarity } from "../src/similarity.js";
import { printTable, writeResults } from "../src/output.js";
import type { Translator, RoundTripResult } from "../src/types.js";

const TARGET_LANG = "zh";
const QUALITY_THRESHOLD = 0.85;

async function pickTranslator(): Promise<Translator> {
  try {
    const libre = createLibreTranslator();
    await libre.translate("hello", "en", "zh");
    console.log("Using LibreTranslate (dedicated translation engine)\n");
    return libre;
  } catch {
    console.log("LibreTranslate not available, falling back to Ollama\n");
  }
  return createOllamaTranslator();
}

async function main() {
  console.log("=== Round-Trip Quality Test (EN → ZH → EN) ===\n");

  const corpus = loadCorpus();
  const translator = await pickTranslator();
  const embedder = createOllamaEmbedder();

  const results: RoundTripResult[] = [];

  for (const entry of corpus) {
    console.log(`Processing: [${entry.category}] ${entry.label}`);

    console.log("  EN → ZH...");
    const translated = await translator.translate(
      entry.text,
      "en",
      TARGET_LANG,
    );

    console.log("  ZH → EN...");
    const roundTripped = await translator.translate(
      translated,
      TARGET_LANG,
      "en",
    );

    console.log("  Computing embeddings...");
    const [origEmbed, rtEmbed] = await Promise.all([
      embedder.embed(entry.text),
      embedder.embed(roundTripped),
    ]);

    const similarity = cosineSimilarity(origEmbed, rtEmbed);
    const flag = similarity < QUALITY_THRESHOLD ? " ⚠️" : " ✓";
    console.log(`  Similarity: ${(similarity * 100).toFixed(1)}%${flag}`);

    results.push({
      category: entry.category,
      label: entry.label,
      original: entry.text,
      translated,
      roundTripped,
      similarity,
    });
  }

  // Summary table
  console.log("\n\n=== Results ===\n");
  const headers = ["Category", "Prompt", "Similarity", "Status"];
  const rows = results.map((r) => [
    r.category,
    r.label.slice(0, 35),
    `${(r.similarity * 100).toFixed(1)}%`,
    r.similarity >= QUALITY_THRESHOLD ? "PASS" : "WARN",
  ]);
  printTable(headers, rows);

  // Aggregate stats
  const sims = results.map((r) => r.similarity);
  const avg = sims.reduce((a, b) => a + b, 0) / sims.length;
  const min = Math.min(...sims);
  const max = Math.max(...sims);
  const warns = sims.filter((s) => s < QUALITY_THRESHOLD).length;

  console.log(`\nAverage similarity: ${(avg * 100).toFixed(1)}%`);
  console.log(`Range: ${(min * 100).toFixed(1)}% – ${(max * 100).toFixed(1)}%`);
  console.log(
    `Warnings (< ${QUALITY_THRESHOLD * 100}%): ${warns}/${results.length}`,
  );

  writeResults("round-trip.json", { results, stats: { avg, min, max, warns } });
}

main().catch((err) => {
  console.error("Round-trip test failed:", err);
  process.exit(1);
});
