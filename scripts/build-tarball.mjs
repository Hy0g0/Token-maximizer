#!/usr/bin/env node
/**
 * Builds a release tarball containing:
 *   - the bundled CLI (dist/bundle/tshrink.cjs)
 *   - a minimal package.json with `bin` pointing at the bundle
 *   - README + LICENSE
 *
 * Output: dist/tarball/tshrink-vX.Y.Z.tgz
 */
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8"));
const version = pkg.version;

const stagingDir = join(root, "dist", "tarball-stage");
const outDir = join(root, "dist", "tarball");

console.log(`📦 Building tarball for tshrink v${version}`);

if (!existsSync(join(root, "dist", "bundle", "tshrink.cjs"))) {
  console.error("❌ dist/bundle/tshrink.cjs not found. Run `npm run bundle` first.");
  process.exit(1);
}

rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(stagingDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

mkdirSync(join(stagingDir, "bin"), { recursive: true });
copyFileSync(
  join(root, "dist", "bundle", "tshrink.cjs"),
  join(stagingDir, "bin", "tshrink.cjs"),
);

const stagedPkg = {
  name: pkg.name,
  version,
  description: pkg.description,
  license: pkg.license,
  bin: { tshrink: "bin/tshrink.cjs" },
  dependencies: { tiktoken: pkg.dependencies.tiktoken },
};
writeFileSync(
  join(stagingDir, "package.json"),
  JSON.stringify(stagedPkg, null, 2) + "\n",
);

for (const file of ["README.md", "LICENSE"]) {
  const src = join(root, file);
  if (existsSync(src)) copyFileSync(src, join(stagingDir, file));
}

// Unversioned filename keeps `releases/latest/download/tshrink.tgz` URLs stable.
const tarballName = `tshrink.tgz`;
execSync(
  `tar -czf "${join(outDir, tarballName)}" -C "${stagingDir}" .`,
  { stdio: "inherit" },
);
rmSync(stagingDir, { recursive: true, force: true });

console.log(`✅ Created dist/tarball/${tarballName}`);
