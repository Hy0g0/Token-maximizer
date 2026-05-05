import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LRUCache, cacheKey } from "../src/cache.js";

describe("LRUCache", () => {
  it("stores and retrieves values", () => {
    const c = new LRUCache<string>(3);
    c.set("a", "1");
    assert.equal(c.get("a"), "1");
    assert.equal(c.size, 1);
  });

  it("evicts oldest entry when capacity exceeded", () => {
    const c = new LRUCache<number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    assert.equal(c.get("a"), undefined);
    assert.equal(c.get("b"), 2);
    assert.equal(c.get("c"), 3);
  });

  it("get() promotes the entry to most-recently-used", () => {
    const c = new LRUCache<number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a");
    c.set("c", 3);
    assert.equal(c.get("a"), 1, "'a' should still be present (just used)");
    assert.equal(c.get("b"), undefined, "'b' should have been evicted");
  });

  it("set() on an existing key updates and re-orders", () => {
    const c = new LRUCache<number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("a", 99);
    c.set("c", 3);
    assert.equal(c.get("a"), 99);
    assert.equal(c.get("b"), undefined);
  });

  it("clear() drops all entries", () => {
    const c = new LRUCache<number>(2);
    c.set("a", 1);
    c.clear();
    assert.equal(c.size, 0);
    assert.equal(c.get("a"), undefined);
  });
});

describe("cacheKey", () => {
  it("returns the same key for equivalent inputs", () => {
    const k1 = cacheKey("hello", { strategy: "code", llm: false });
    const k2 = cacheKey("hello", { llm: false, strategy: "code" });
    assert.equal(k1, k2);
  });

  it("returns different keys for different text", () => {
    const k1 = cacheKey("hello", { strategy: "code" });
    const k2 = cacheKey("world", { strategy: "code" });
    assert.notEqual(k1, k2);
  });

  it("returns different keys when an option changes", () => {
    const k1 = cacheKey("hello", { strategy: "code" });
    const k2 = cacheKey("hello", { strategy: "aggressive" });
    assert.notEqual(k1, k2);
  });

  it("returns hex-formatted sha256 (64 chars)", () => {
    const k = cacheKey("hello", { x: 1 });
    assert.match(k, /^[0-9a-f]{64}$/);
  });
});
