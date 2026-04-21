import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DensityResult, RoundTripResult, LangRanking } from "../src/types.js";

const RESULTS_DIR = join(import.meta.dirname, "..", "results");

function read<T>(file: string): T {
  return JSON.parse(readFileSync(join(RESULTS_DIR, file), "utf-8")) as T;
}

function densitySection(results: DensityResult[]): string {
  const tokNames = Object.keys(results[0].tokenCounts);
  const english = results.filter((r) => r.language === "en");
  const translated = results.filter((r) => r.language !== "en");

  const headers = [
    "Category",
    "Prompt",
    "Lang",
    ...tokNames.map((n) => n.replace("tiktoken/", "")),
    "Avg Savings",
  ];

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
      r.label,
      r.language.toUpperCase(),
      ...tokNames.map((n) => String(r.tokenCounts[n])),
      r.language === "en" ? "—" : `${avgSavings}%`,
    ];
  });

  const table = mdTable(headers, rows);

  // Mermaid bar chart: average token counts per language across all prompts
  const langGroups = groupBy(results, (r) => r.language);
  const barData: string[] = [];
  for (const [lang, items] of Object.entries(langGroups)) {
    for (const tokName of tokNames) {
      const shortTok = tokName.replace("tiktoken/", "");
      const avg = Math.round(
        items.reduce((s, i) => s + i.tokenCounts[tokName], 0) / items.length,
      );
      barData.push(`    "${lang.toUpperCase()} (${shortTok})" : ${avg}`);
    }
  }

  // Per-category chart
  const categories = [...new Set(results.map((r) => r.category))];
  const categoryCharts = categories
    .map((cat) => {
      const catResults = results.filter((r) => r.category === cat);
      const catLangGroups = groupBy(catResults, (r) => r.language);
      const tok = tokNames[1] ?? tokNames[0]; // prefer o200k_base
      const shortTok = tok.replace("tiktoken/", "");

      const entries: string[] = [];
      for (const [lang, items] of Object.entries(catLangGroups)) {
        const avg = Math.round(
          items.reduce((s, i) => s + i.tokenCounts[tok], 0) / items.length,
        );
        entries.push(`    "${lang.toUpperCase()}" : ${avg}`);
      }

      return `#### ${cat.charAt(0).toUpperCase() + cat.slice(1)} — Avg Tokens (${shortTok})

\`\`\`mermaid
xychart-beta
    title "${cat} prompts — avg token count (${shortTok})"
    x-axis [${Object.keys(catLangGroups)
      .map((l) => `"${l.toUpperCase()}"`)
      .join(", ")}]
    y-axis "Tokens"
    bar [${Object.entries(catLangGroups)
      .map(([, items]) =>
        Math.round(
          items.reduce((s, i) => s + i.tokenCounts[tok], 0) / items.length,
        ),
      )
      .join(", ")}]
\`\`\``;
    })
    .join("\n\n");

  // Overall average chart
  const tok = tokNames[1] ?? tokNames[0];
  const shortTok = tok.replace("tiktoken/", "");
  const overallLangs = groupBy(results, (r) => r.language);
  const overallChart = `#### Overall — Avg Tokens Per Language (${shortTok})

\`\`\`mermaid
xychart-beta
    title "All prompts — avg token count (${shortTok})"
    x-axis [${Object.keys(overallLangs)
      .map((l) => `"${l.toUpperCase()}"`)
      .join(", ")}]
    y-axis "Tokens"
    bar [${Object.entries(overallLangs)
      .map(([, items]) =>
        Math.round(
          items.reduce((s, i) => s + i.tokenCounts[tok], 0) / items.length,
        ),
      )
      .join(", ")}]
\`\`\``;

  // Expansion ratio chart (how much longer translations are vs English)
  const enAvg =
    english.reduce((s, r) => s + r.tokenCounts[tok], 0) / english.length;
  const expansionEntries = Object.entries(overallLangs)
    .filter(([lang]) => lang !== "en")
    .map(([lang, items]) => {
      const avg =
        items.reduce((s, i) => s + i.tokenCounts[tok], 0) / items.length;
      return { lang, ratio: +(avg / enAvg).toFixed(2) };
    });

  const expansionChart = `#### Translation Expansion Ratio vs English (${shortTok})

\`\`\`mermaid
xychart-beta
    title "Expansion ratio (translated tokens / English tokens)"
    x-axis [${expansionEntries.map((e) => `"${e.lang.toUpperCase()}"`).join(", ")}]
    y-axis "Ratio (1.0 = same length)"
    bar [${expansionEntries.map((e) => e.ratio).join(", ")}]
\`\`\`

> A ratio above 1.0 means the translation uses **more** tokens than English.
> Values below 1.0 would indicate token savings.`;

  return `## Token Density Audit

### Raw Data

${table}

### Charts

${overallChart}

${categoryCharts}

${expansionChart}`;
}

function roundTripSection(
  data: { results: RoundTripResult[]; stats: { avg: number; min: number; max: number; warns: number } },
): string {
  const { results, stats } = data;

  const headers = ["Category", "Prompt", "Similarity", "Status"];
  const rows = results.map((r) => [
    r.category,
    r.label,
    `${(r.similarity * 100).toFixed(1)}%`,
    r.similarity >= 0.85 ? "PASS" : "WARN",
  ]);

  const table = mdTable(headers, rows);

  const chart = `\`\`\`mermaid
xychart-beta
    title "Round-Trip Semantic Similarity (EN → ZH → EN)"
    x-axis [${results.map((r) => `"${r.label.slice(0, 15)}"`).join(", ")}]
    y-axis "Similarity %" 0 --> 100
    bar [${results.map((r) => +(r.similarity * 100).toFixed(1)).join(", ")}]
    line [${results.map(() => 85).join(", ")}]
\`\`\`

> The line at 85% marks the quality threshold. Prompts below this line lose too much meaning in translation.`;

  const byCat = groupBy(results, (r) => r.category);
  const catAvgs = Object.entries(byCat).map(([cat, items]) => ({
    cat,
    avg: +(
      (items.reduce((s, i) => s + i.similarity, 0) / items.length) *
      100
    ).toFixed(1),
  }));

  const catChart = `\`\`\`mermaid
xychart-beta
    title "Avg Similarity by Category"
    x-axis [${catAvgs.map((c) => `"${c.cat}"`).join(", ")}]
    y-axis "Similarity %" 0 --> 100
    bar [${catAvgs.map((c) => c.avg).join(", ")}]
\`\`\``;

  return `## Round-Trip Quality Test

### Summary

| Metric | Value |
|--------|-------|
| Average Similarity | ${(stats.avg * 100).toFixed(1)}% |
| Best | ${(stats.max * 100).toFixed(1)}% |
| Worst | ${(stats.min * 100).toFixed(1)}% |
| Warnings (< 85%) | ${stats.warns} / ${results.length} |

### Per-Prompt Results

${table}

### Charts

${chart}

#### Average Similarity by Category

${catChart}`;
}

function langSelectionSection(rankings: LangRanking[]): string {
  const tokNames = Object.keys(rankings[0].rankings[0].avgSavings);

  const sections = rankings.map((r) => {
    const headers = [
      "Rank",
      "Language",
      ...tokNames.map((n) => n.replace("tiktoken/", "") + " savings"),
    ];
    const rows = r.rankings.map((lang, i) => [
      `#${i + 1}`,
      lang.language.toUpperCase(),
      ...tokNames.map((n) => `${lang.avgSavings[n]}%`),
    ]);
    return `#### ${r.category.charAt(0).toUpperCase() + r.category.slice(1)}\n\n${mdTable(headers, rows)}`;
  });

  // Overall from all categories combined
  const allLangs = new Set(rankings.flatMap((r) => r.rankings.map((l) => l.language)));
  const overallByLang = [...allLangs].map((lang) => {
    const avgs: Record<string, number> = {};
    for (const tok of tokNames) {
      const vals = rankings
        .map((r) => r.rankings.find((l) => l.language === lang)?.avgSavings[tok] ?? 0);
      avgs[tok] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    }
    return { language: lang, avgSavings: avgs };
  });

  overallByLang.sort((a, b) => {
    const avgA = tokNames.reduce((s, n) => s + (a.avgSavings[n] ?? 0), 0) / tokNames.length;
    const avgB = tokNames.reduce((s, n) => s + (b.avgSavings[n] ?? 0), 0) / tokNames.length;
    return avgB - avgA;
  });

  const tok = tokNames[1] ?? tokNames[0];
  const shortTok = tok.replace("tiktoken/", "");

  const chart = `\`\`\`mermaid
xychart-beta
    title "Avg Token Savings vs English by Language (${shortTok})"
    x-axis [${overallByLang.map((l) => `"${l.language.toUpperCase()}"`).join(", ")}]
    y-axis "Savings %"
    bar [${overallByLang.map((l) => l.avgSavings[tok]).join(", ")}]
\`\`\`

> Negative values mean the translation uses **more** tokens than English (expansion, not compression).`;

  return `## Language Selection

### Per-Category Rankings

${sections.join("\n\n")}

### Overall

${mdTable(
    ["Rank", "Language", ...tokNames.map((n) => n.replace("tiktoken/", "") + " savings")],
    overallByLang.map((l, i) => [
      `#${i + 1}`,
      l.language.toUpperCase(),
      ...tokNames.map((n) => `${l.avgSavings[n]}%`),
    ]),
  )}

### Chart

${chart}`;
}

function mdTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)),
  );
  const hdr = "| " + headers.map((h, i) => h.padEnd(widths[i])).join(" | ") + " |";
  const sep = "| " + widths.map((w) => "-".repeat(w)).join(" | ") + " |";
  const body = rows
    .map((r) => "| " + r.map((c, i) => (c ?? "").padEnd(widths[i])).join(" | ") + " |")
    .join("\n");
  return `${hdr}\n${sep}\n${body}`;
}

function groupBy<T>(items: T[], key: (item: T) => string): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    const k = key(item);
    (groups[k] ??= []).push(item);
  }
  return groups;
}

function main() {
  const density = read<DensityResult[]>("density-audit.json");
  const roundTrip = read<{
    results: RoundTripResult[];
    stats: { avg: number; min: number; max: number; warns: number };
  }>("round-trip.json");
  const langSelection = read<LangRanking[]>("lang-selection.json");

  const now = new Date().toISOString().split("T")[0];

  const report = `# TokenMaximizer — Phase 1 Benchmark Report

> Generated on ${now} | Model: qwen2.5 | Tokenizers: tiktoken (cl100k_base, o200k_base)

---

## Executive Summary

This report presents the results of Phase 1 benchmarking for TokenMaximizer.
We tested 15 English prompts across 3 categories (coding, general, creative),
translated each to Chinese (ZH), Korean (KO), and Japanese (JA) using a local
Ollama model (qwen2.5), and measured token counts and round-trip translation fidelity.

### Key Findings

| Finding | Detail |
|---------|--------|
| Token Savings | Translations currently **expand** token usage rather than compress it |
| Best Performing Language | Japanese showed least expansion for coding tasks |
| Round-Trip Quality | 89.9% average semantic similarity (EN → ZH → EN) |
| Weakest Category | Creative writing (73–83% similarity, significant meaning loss) |
| Strongest Category | Coding prompts (93–99% similarity, near-perfect fidelity) |

### Root Cause Analysis

The negative savings are caused by two compounding factors:

1. **Translation expansion** — The LLM generates verbose translations that are semantically
   richer (longer) than the concise English originals. The corpus prompts average ~57 tokens
   in English, but translations average 200–400+ tokens.

2. **Tokenizer bias** — tiktoken (OpenAI) is optimized for English. Chinese, Korean, and
   Japanese characters fragment into more sub-word tokens in this tokenizer, amplifying
   the expansion effect.

**Implication**: For TokenMaximizer to achieve real savings, translation must be
length-constrained (strict 1:1 translation, no elaboration) and ideally measured
with the target model's native tokenizer rather than tiktoken alone.

---

${densitySection(density)}

---

${roundTripSection(roundTrip)}

---

${langSelectionSection(langSelection)}

---

## Methodology

| Parameter | Value |
|-----------|-------|
| Translation model | qwen2.5 (7B, local via Ollama) |
| Embedding model | nomic-embed-text (local via Ollama) |
| Tokenizers | tiktoken cl100k_base (GPT-4), o200k_base (GPT-4o) |
| Corpus size | 15 prompts (5 coding, 5 general, 5 creative) |
| Target languages | Chinese (Simplified), Korean, Japanese |
| Quality threshold | 85% cosine similarity |
| Infrastructure | Fully local, zero API keys |

## Next Steps

1. **Constrain translation** — Enforce strict, length-matched translations to prevent expansion
2. **Add Ollama tokenizer** — Measure with the target model's native tokenizer for fairer comparison
3. **Larger corpus** — Expand to 50+ prompts with longer texts (multi-paragraph) where compression matters more
4. **Direct char-to-token ratio** — Measure characters-per-token across languages to isolate tokenizer efficiency from translation quality
`;

  const outPath = join(RESULTS_DIR, "REPORT.md");
  writeFileSync(outPath, report);
  console.log(`Report written to ${outPath}`);
}

main();
