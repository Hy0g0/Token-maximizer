import { createHash } from "node:crypto";

/**
 * Tiny LRU cache. Insert order = most-recently-set; evict from the front
 * once size exceeds capacity. `get` promotes the entry.
 *
 * Used by the pipeline to short-circuit identical prompts so we don't pay
 * the LLM/translation round-trip twice for the same input + options.
 */
export class LRUCache<V> {
  private readonly map = new Map<string, V>();
  constructor(public readonly capacity: number = 256) {}

  get size(): number {
    return this.map.size;
  }

  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v === undefined) return undefined;
    // Re-insert to mark as most recently used.
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  clear(): void {
    this.map.clear();
  }
}

/**
 * Build a stable cache key from input text and any options that influence
 * the output. Anything not in this hash is implicitly assumed to not affect
 * the result (e.g. the cache is invalidated by changing the system prompt).
 */
export function cacheKey(input: string, fingerprint: Record<string, unknown>): string {
  const sorted = Object.keys(fingerprint)
    .sort()
    .map((k) => [k, fingerprint[k]]);
  const payload = JSON.stringify({ input, fp: sorted });
  return createHash("sha256").update(payload).digest("hex");
}
