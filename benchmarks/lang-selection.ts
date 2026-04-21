import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { printTable, writeResults } from "../src/output.js";
import type { DensityResult, LangRanking } from "../src/types.js";

const RESULTS_DIR = join(import.meta.dirname, "..", "results");
const DENSITY_FILE = join(RESULTS_DIR, "density-audit.json");

function loadDensityResults(): DensityResult[] {
  if (!existsSync(DENSITY_FILE)) {
    console.error(
      "density-audit.json not found. Run `npm run bench:density` first.",
    );
    process.exit(1);
  }
  return JSON.parse(readFileSync(DENSITY_FILE, "utf-8")) as DensityResult[];
}

function groupBy<T>(items: T[], key: (item: T) => string): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    const k = key(item);
    (groups[k] ??= []).push(item);
  }
  return groups;
}

function avgRecord(records: Record<string, number>[]): Record<string, number> {
  if (records.length === 0) return {};
  const keys = Object.keys(records[0]);
  const result: Record<string, number> = {};
  for (const k of keys) {
    result[k] = Math.round(
      records.reduce((s, r) => s + (r[k] ?? 0), 0) / records.length,
    );
  }
  return result;
}

async function main() {
  console.log("=== Language Selection Analysis ===\n");
  console.log(
    "Analyzing density audit results to rank ZH vs KO vs JA per category.\n",
  );

  const allResults = loadDensityResults();
  const translated = allResults.filter((r) => r.language !== "en");

  const tokNames = Object.keys(translated[0]?.tokenCounts ?? {});
  const byCategory = groupBy(translated, (r) => r.category);

  const rankings: LangRanking[] = [];

  for (const [category, entries] of Object.entries(byCategory)) {
    const byLang = groupBy(entries, (r) => r.language);

    const langStats = Object.entries(byLang)
      .map(([lang, items]) => ({
        language: lang,
        avgSavings: avgRecord(items.map((i) => i.savingsVsEnglish)),
      }))
      .sort((a, b) => {
        const avgA =
          tokNames.reduce((s, n) => s + (a.avgSavings[n] ?? 0), 0) /
          tokNames.length;
        const avgB =
          tokNames.reduce((s, n) => s + (b.avgSavings[n] ?? 0), 0) /
          tokNames.length;
        return avgB - avgA;
      });

    rankings.push({ category, rankings: langStats });
  }

  // Print per-category ranking tables
  for (const ranking of rankings) {
    console.log(`\n--- ${ranking.category.toUpperCase()} ---`);
    const headers = ["Rank", "Language", ...tokNames.map((n) => `${n} savings`)];
    const rows = ranking.rankings.map((r, i) => [
      `#${i + 1}`,
      r.language,
      ...tokNames.map((n) => `${r.avgSavings[n] ?? 0}%`),
    ]);
    printTable(headers, rows);
  }

  // Overall ranking across all categories
  console.log("\n\n--- OVERALL ---");
  const allByLang = groupBy(translated, (r) => r.language);
  const overall = Object.entries(allByLang)
    .map(([lang, items]) => ({
      language: lang,
      avgSavings: avgRecord(items.map((i) => i.savingsVsEnglish)),
    }))
    .sort((a, b) => {
      const avgA =
        tokNames.reduce((s, n) => s + (a.avgSavings[n] ?? 0), 0) /
        tokNames.length;
      const avgB =
        tokNames.reduce((s, n) => s + (b.avgSavings[n] ?? 0), 0) /
        tokNames.length;
      return avgB - avgA;
    });

  const headers = ["Rank", "Language", ...tokNames.map((n) => `${n} savings`)];
  const rows = overall.map((r, i) => [
    `#${i + 1}`,
    r.language,
    ...tokNames.map((n) => `${r.avgSavings[n] ?? 0}%`),
  ]);
  printTable(headers, rows);

  const winner = overall[0];
  const avgWin =
    tokNames.reduce((s, n) => s + (winner.avgSavings[n] ?? 0), 0) /
    tokNames.length;
  console.log(
    `\nBest overall: ${winner.language} with ~${Math.round(avgWin)}% average token savings`,
  );

  writeResults("lang-selection.json", rankings);
}

main().catch((err) => {
  console.error("Language selection analysis failed:", err);
  process.exit(1);
});
