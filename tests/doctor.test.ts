import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDoctor, type CheckResult } from "../src/doctor.js";

describe("doctor formatDoctor", () => {
  const fixture: CheckResult[] = [
    { name: "tiktoken (o200k_base)", ok: true, detail: "WASM ready", latencyMs: 12 },
    { name: "Ollama (http://localhost:11434)", ok: false, detail: "unreachable: ECONNREFUSED" },
    { name: "LibreTranslate (http://localhost:5000)", ok: true, detail: "10 langs", latencyMs: 5 },
  ];

  it("renders a check icon per result", () => {
    const out = formatDoctor(fixture);
    assert.match(out, /✅ tiktoken/);
    assert.match(out, /❌ Ollama/);
    assert.match(out, /✅ LibreTranslate/);
  });

  it("includes latency for healthy checks only", () => {
    const out = formatDoctor(fixture);
    assert.match(out, /tiktoken.*\(12ms\)/);
    assert.match(out, /LibreTranslate.*\(5ms\)/);
    assert.ok(!/Ollama.*\(\d+ms\)/.test(out), "failed check should not show latency");
  });

  it("reports the pass count", () => {
    const out = formatDoctor(fixture);
    assert.match(out, /2\/3 checks passed/);
  });

  it("notes graceful degradation when something fails", () => {
    const out = formatDoctor(fixture);
    assert.match(out, /degrade gracefully/);
  });

  it("does NOT mention degradation when all checks pass", () => {
    const allOk = fixture.map((r) => ({ ...r, ok: true }));
    const out = formatDoctor(allOk);
    assert.ok(!/degrade gracefully/.test(out));
  });
});
