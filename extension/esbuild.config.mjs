import { build, context } from "esbuild";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, "package.json"), "utf-8"));

const watch = process.argv.includes("--watch");

/** @type {import("esbuild").BuildOptions} */
const options = {
  entryPoints: [join(__dirname, "src", "extension.ts")],
  bundle: true,
  outfile: join(__dirname, "dist", "extension.cjs"),
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  loader: {
    ".wasm": "binary",
  },
  sourcemap: true,
  minify: !watch,
  define: {
    __TSHRINK_VERSION__: JSON.stringify(pkg.version),
  },
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
  console.log("👀 watching extension/ for changes…");
} else {
  await build(options);
  console.log(`✅ Bundled extension v${pkg.version}`);
}
