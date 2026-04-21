import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CorpusEntry } from "./types.js";

const CORPUS_DIR = join(import.meta.dirname, "..", "corpus");

/**
 * Parses a corpus file where entries are separated by "---" on its own line.
 * First line of each entry is the label, rest is the prompt text.
 */
function parseCorpusFile(
  filename: string,
  category: CorpusEntry["category"],
): CorpusEntry[] {
  const raw = readFileSync(join(CORPUS_DIR, filename), "utf-8");
  const blocks = raw.split(/\n---\n/).filter((b) => b.trim().length > 0);

  return blocks.map((block) => {
    const lines = block.trim().split("\n");
    const label = lines[0].replace(/^#+\s*/, "").trim();
    const text = lines.slice(1).join("\n").trim();
    return { category, label, text };
  });
}

export function loadCorpus(): CorpusEntry[] {
  return [
    ...parseCorpusFile("coding.txt", "coding"),
    ...parseCorpusFile("general.txt", "general"),
    ...parseCorpusFile("creative.txt", "creative"),
  ];
}
