#!/usr/bin/env node
/**
 * Wraps `pkg` to:
 *   1. Build standalone binaries for macOS/Linux/Windows
 *   2. Rename outputs from `token-maximizer-*` to `tshrink-vX.Y.Z-*`
 *
 * Output: dist/binaries/tshrink-vX.Y.Z-{platform}-{arch}[.exe]
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8"));
const version = pkg.version;
const outDir = join(root, "dist", "binaries");

console.log(`📦 Building binaries for tshrink v${version}`);

if (!existsSync(join(root, "dist", "bundle", "tshrink.cjs"))) {
  console.error("❌ dist/bundle/tshrink.cjs not found. Run `npm run bundle` first.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

execSync(
  `npx pkg dist/bundle/tshrink.cjs --config package.json --out-path "${outDir}" --compress GZip`,
  { stdio: "inherit", cwd: root },
);

const renamed = [];
for (const file of readdirSync(outDir)) {
  if (!file.startsWith("token-maximizer-")) continue;
  const suffix = file.replace("token-maximizer-", "");
  // Unversioned filenames keep `releases/latest/download/<file>` URLs stable.
  const newName = `tshrink-${suffix}`;
  renameSync(join(outDir, file), join(outDir, newName));
  renamed.push(newName);
}

console.log("\n✅ Built binaries:");
for (const name of renamed) console.log(`   - ${name}`);
