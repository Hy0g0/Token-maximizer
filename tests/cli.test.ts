import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, "..", "src", "cli.ts");

function runCli(args: string[], input?: string) {
  return spawnSync("npx", ["tsx", CLI, ...args], {
    input,
    encoding: "utf-8",
    env: { ...process.env, FORCE_COLOR: "0" },
  });
}

describe("tshrink CLI (offline)", () => {
  it("prints top-level help with --help", () => {
    const result = runCli(["--help"]);
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes("tshrink"));
    assert.ok(result.stdout.includes("compress"));
    assert.ok(result.stdout.includes("doctor"));
  });

  it("prints subcommand help with `compress --help`", () => {
    const result = runCli(["compress", "--help"]);
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes("--strategy"));
    assert.ok(result.stdout.includes("--offline"));
    assert.ok(result.stdout.includes("--no-cache"));
  });

  it("prints version with --version", () => {
    const result = runCli(["--version"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+$/);
  });

  it("compresses a verbose prompt with --no-llm --no-translate", () => {
    const result = runCli([
      "--no-llm",
      "--no-translate",
      "Could you please refactor this function. Thanks!",
    ]);
    assert.equal(result.status, 0);
    assert.ok(!result.stdout.includes("Could you please"));
    assert.ok(!result.stdout.includes("Thanks!"));
    assert.ok(result.stdout.includes("Be concise"));
  });

  it("respects --no-concise", () => {
    const result = runCli([
      "--no-llm",
      "--no-translate",
      "--no-concise",
      "Please debug my code.",
    ]);
    assert.equal(result.status, 0);
    assert.ok(!result.stdout.includes("Be concise"));
  });

  it("reads prompt from stdin", () => {
    const result = runCli(
      ["--no-llm", "--no-translate", "--no-concise"],
      "Could you please write tests?",
    );
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes("Write tests"));
  });

  it("produces valid JSON with --json", () => {
    const result = runCli([
      "--no-llm",
      "--no-translate",
      "--json",
      "Please refactor my code.",
    ]);
    assert.equal(result.status, 0);
    const data = JSON.parse(result.stdout);
    assert.ok(Array.isArray(data.stages));
    assert.ok(data.stages.length > 0);
    assert.ok(typeof data.final === "string");
    assert.ok(typeof data.totalSavings === "object");
  });

  it("rejects unknown --strategy", () => {
    const result = runCli([
      "--no-llm",
      "--no-translate",
      "--strategy",
      "bogus",
      "test",
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Unknown strategy/);
  });

  it("errors on empty input with no args and no stdin", () => {
    const result = runCli(["--no-llm", "--no-translate"], "");
    assert.notEqual(result.status, 0);
  });

  it("--offline behaves like --no-llm --no-translate", () => {
    const result = runCli([
      "--offline",
      "Could you please refactor this. Thanks!",
    ]);
    assert.equal(result.status, 0);
    assert.ok(!result.stdout.includes("Could you please"));
    assert.ok(result.stdout.includes("Be concise"));
  });

  it("doctor --json runs and outputs an array of checks", () => {
    const result = runCli(["doctor", "--json"]);
    // exit code is 1 when external services are down (expected in CI),
    // but the JSON output should still be valid.
    const data = JSON.parse(result.stdout);
    assert.ok(Array.isArray(data));
    assert.ok(data.length >= 3);
    assert.ok(data.some((c: { name: string }) => /tiktoken/.test(c.name)));
    assert.ok(data.some((c: { name: string }) => /Ollama/.test(c.name)));
    assert.ok(data.some((c: { name: string }) => /LibreTranslate/.test(c.name)));
  });
});
