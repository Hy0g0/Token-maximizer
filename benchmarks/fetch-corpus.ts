/**
 * Fetches 150 real coding questions from the Stack Overflow Python Q&A dataset
 * on HuggingFace and saves them as a local JSON corpus.
 *
 * Source: luisroque/instruct-python-llama2-500k (501k rows)
 * We sample from different offsets to get variety.
 */

import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const HF_API = "https://datasets-server.huggingface.co/rows";
const DATASET = "luisroque/instruct-python-llama2-500k";
const TARGET_COUNT = 150;
const BATCH_SIZE = 100;

function extractQuestion(raw: string): string | null {
  const match = raw.match(/<\/SYS>>\n\n([\s\S]*?)\n \[\/INST\]/);
  if (!match) return null;
  let q = match[1].trim();
  if (q.length < 30 || q.length > 500) return null;
  return q;
}

async function fetchBatch(offset: number, length: number): Promise<string[]> {
  const url = `${HF_API}?dataset=${encodeURIComponent(DATASET)}&config=default&split=train&offset=${offset}&length=${length}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HuggingFace API error: ${resp.status}`);
  const data = (await resp.json()) as {
    rows: Array<{ row: { text: string } }>;
  };
  const questions: string[] = [];
  for (const row of data.rows) {
    const q = extractQuestion(row.row.text);
    if (q) questions.push(q);
  }
  return questions;
}

async function main() {
  console.log(`Fetching ${TARGET_COUNT} coding questions from HuggingFace...`);
  console.log(`Dataset: ${DATASET}\n`);

  const allQuestions: string[] = [];
  const offsets = [0, 500, 1500, 3000, 5000, 8000, 12000, 20000, 50000, 100000, 150000, 200000, 250000, 300000, 400000];

  for (const offset of offsets) {
    if (allQuestions.length >= TARGET_COUNT) break;

    console.log(`  Fetching batch at offset ${offset}...`);
    try {
      const batch = await fetchBatch(offset, BATCH_SIZE);
      console.log(`    Got ${batch.length} valid questions`);
      allQuestions.push(...batch);
    } catch (err) {
      console.log(`    Failed: ${err}`);
    }
  }

  const final = allQuestions.slice(0, TARGET_COUNT);
  console.log(`\nTotal questions: ${final.length}`);

  const lengths = final.map((q) => q.length);
  console.log(`Avg length: ${Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length)} chars`);
  console.log(`Min: ${Math.min(...lengths)} | Max: ${Math.max(...lengths)} chars`);

  const outPath = join(__dirname, "..", "corpus", "stackoverflow-150.json");
  writeFileSync(outPath, JSON.stringify(final, null, 2));
  console.log(`\nSaved to ${outPath}`);
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
