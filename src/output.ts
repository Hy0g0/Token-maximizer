import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const RESULTS_DIR = join(import.meta.dirname, "..", "results");

export function writeResults(filename: string, data: unknown): void {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const path = join(RESULTS_DIR, filename);
  writeFileSync(path, JSON.stringify(data, null, 2));
  console.log(`\nResults written to ${path}`);
}

export function printTable(
  headers: string[],
  rows: string[][],
): void {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)),
  );

  const sep = widths.map((w) => "-".repeat(w + 2)).join("|");
  const fmt = (row: string[]) =>
    row.map((cell, i) => ` ${cell.padEnd(widths[i])} `).join("|");

  console.log(fmt(headers));
  console.log(sep);
  for (const row of rows) {
    console.log(fmt(row));
  }
}
