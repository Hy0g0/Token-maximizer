# TokenMaximizer — Parameter Comparison Tracker

> This file tracks every experiment run so we can compare parameter combinations
> and find the best tradeoff between **token savings** and **semantic similarity**.

---

## Experiment Log

### Run #1 — Baseline with qwen2.5 (7B)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5 (7B, 4.7GB) |
| Translation | LibreTranslate |
| Token counter | tiktoken o200k_base |
| Compression prompt | Standard (aggressive) |
| Shorthand | Enabled (with skip-if-no-gain guard) |
| Date | 2026-04-20 |

| Source | Prompts | Avg Savings | Avg Similarity | Min Similarity |
|--------|---------|-------------|----------------|----------------|
| EN     | 5       | 50%         | 90.2%          | 83.8%          |
| FR     | 3       | 61%         | 63.9%          | 57.6%          |
| DE     | 3       | 57%         | 47.4%          | 36.2%          |
| RU     | 3       | 69%         | 48.1%          | 41.1%          |
| ES     | 3       | 57%         | 53.5%          | 45.2%          |
| **ALL**| **17**  | **57%**     | **62.2%**      | **36.2%**      |

```mermaid
xychart-beta
    title "Run #1 — 7B Model: Savings vs Similarity by Language"
    x-axis ["EN", "FR", "DE", "RU", "ES"]
    y-axis "%" 0 --> 100
    bar [50, 61, 57, 69, 57]
    line [90, 64, 47, 48, 54]
```

> Bars = Avg Savings | Line = Avg Similarity

**Notes:** LLM compression with 7B was moderate — rules did most of the work for
English prompts. Shorthand rarely activated. Similarity was high for EN (90%+) but
dropped significantly for non-English due to translation step.

---

### Run #2 — Lightweight model qwen2.5:0.5b (397MB)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5:0.5b (397MB) |
| Translation | LibreTranslate |
| Token counter | tiktoken o200k_base |
| Compression prompt | Standard (aggressive) |
| Shorthand | Enabled (with skip-if-no-gain guard) |
| Date | 2026-04-20 |

| Source | Prompts | Avg Savings | Avg Similarity | Min Similarity |
|--------|---------|-------------|----------------|----------------|
| EN     | 5       | 52%         | 80%            | 53.5%          |
| FR     | 3       | 74%         | 60.2%          | 56.4%          |
| DE     | 3       | 65%         | 53.6%          | 51.9%          |
| RU     | 3       | 66%         | 50%            | 44.5%          |
| ES     | 3       | 65%         | 57.1%          | 51.9%          |
| **ALL**| **17**  | **63%**     | **62.5%**      | **44.5%**      |

```mermaid
xychart-beta
    title "Run #2 — 0.5B Model: Savings vs Similarity by Language"
    x-axis ["EN", "FR", "DE", "RU", "ES"]
    y-axis "%" 0 --> 100
    bar [52, 74, 65, 66, 65]
    line [80, 60, 54, 50, 57]
```

> Bars = Avg Savings | Line = Avg Similarity

**Notes:** The 0.5B model is more aggressive than 7B — compresses harder (63% vs 57%
avg savings) but at cost of English similarity dropping from 90% to 80%. For non-EN,
similarity is comparable. The 0.5B model sometimes overwrites meaning rather than
just trimming. Shorthand almost never helps because LLM already compresses hard.

---

### 7B vs 0.5B Model Comparison

```mermaid
xychart-beta
    title "Model Size Impact: Avg Savings vs Avg Similarity"
    x-axis ["7B savings", "7B similarity", "0.5B savings", "0.5B similarity"]
    y-axis "%" 0 --> 100
    bar [57, 62, 63, 63]
```

---

## Dimensions to Test

| Dimension | Options | Current |
|-----------|---------|---------|
| Pipeline model | qwen2.5:0.5b, qwen2.5:1.5b, qwen2.5 (7B) | 0.5b |
| Compression prompt | aggressive, conservative, minimal | aggressive |
| Shorthand | on, off | on (skip-if-no-gain) |
| Concise output instruction | off, suffix, system prompt | off |
| Rule-based compression | on, off, light | on |
| Translation engine | LibreTranslate, Ollama, both | LibreTranslate |

---

## Key Metrics

- **Avg Savings**: % reduction in o200k_base token count (higher = more compressed)
- **Avg Similarity**: Cosine similarity between original and final prompt embeddings (higher = better meaning preservation)
- **Min Similarity**: Worst-case single prompt — if this is too low, users will see broken prompts
- **Target**: Find the sweet spot where savings are high (>40%) AND similarity stays above 75%

---

## Summary Table (all runs)

```mermaid
xychart-beta
    title "All Experiments: Savings vs Similarity"
    x-axis ["#1 7B aggr", "#2 0.5B aggr", "#3a aggr", "#3b conserv", "#3c minimal", "#3d rules"]
    y-axis "%" 0 --> 100
    bar [57, 63, 46, 42, 54, 20]
    line [62, 63, 89, 92, 78, 97]
```

> Bars = Avg Savings | Line = Avg Similarity — the ideal is both bars high AND line high

| Run | Model | Compression | Savings | Similarity | Min Sim | Notes |
|-----|-------|-------------|---------|------------|---------|-------|
| #1  | 7B    | aggressive  | 57%     | 62.2%      | 36.2%   | Baseline |
| #2  | 0.5b  | aggressive  | 63%     | 62.5%      | 44.5%   | Current — smaller model, harder compression |
| #3a | 0.5b  | aggressive  | 46%     | 89%        | 82.5%   | A/B test (EN-only, 3 prompts) |
| #3b | 0.5b  | conservative| 42%     | 91.5%      | 86.7%   | A/B test — **best tradeoff** |
| #3c | 0.5b  | minimal     | 54%     | 77.7%      | 59.2%   | A/B test — too lossy |
| #3d | 0.5b  | rules-only  | 20%     | 96.5%      | 94.9%   | A/B test — safest, lowest savings |
| #4a | 0.5b  | compress only (no concise)    | 6% total   | n/a     | n/a     | Input savings don't reduce output |
| #4b | 0.5b  | "be concise" only             | 50% total  | n/a     | n/a     | Biggest single lever |
| #4c | 0.5b  | compress + "be concise"        | **57% total** | n/a  | n/a     | **Best combo** |
| #4d | 0.5b  | shorthand + "be concise"       | 62% total  | n/a     | n/a     | Highest savings but shorthand is unreliable |
| #5a | 0.5b  | conservative, no floor (code)  | 27% total  | 81.1%   | 58.6%   | Prompt 3 garbled by shorthand |
| #5b | 0.5b  | conservative + 25% floor (code)| 28% total  | **87.3%** | 76.6% | Floor catches over-compression |
| #5c | 0.5b  | **code-prompt** + 25% floor    | 24% total  | **86.9%** | 84.7% | **Most consistent — min sim 84.7%** |


---

### A/B Test — Compression Prompt Comparison (2026-04-20)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5:0.5b (397MB) |
| Translation | skipped (EN-only test) |
| Token counter | tiktoken o200k_base |
| Prompts | 3 English |

| Variant | Prompt Style | Avg Savings | Avg Similarity | Min Similarity |
|---------|-------------|-------------|----------------|----------------|
| aggressive | aggressive | 46% | 89% | 82.5% |
| conservative | conservative | 42% | 91.5% | 86.7% |
| minimal | minimal | 54% | 77.7% | 59.2% |
| rules-only | none (rules only) | 20% | 96.5% | 94.9% |
| conservative+no-shorthand | conservative | 42% | 86.2% | 79.7% |

```mermaid
xychart-beta
    title "A/B Prompt Comparison: Savings vs Similarity (EN-only)"
    x-axis ["aggressive", "conservative", "minimal", "rules-only", "conserv+no-short"]
    y-axis "%" 0 --> 100
    bar [46, 42, 54, 20, 42]
    line [89, 92, 78, 97, 86]
```

> Bars = Avg Savings | Line = Avg Similarity

**Analysis:**
- **Conservative** is the clear winner: 42% savings with 91.5% similarity and min 86.7%
- **Aggressive** saves slightly more (46%) but drops similarity to 89% — still viable
- **Minimal** is too unpredictable — the small model sometimes garbles meaning (59.2% min sim)
- **Rules-only** is the safest option (96.5% sim) but only saves 20% — good fallback
- **Shorthand** adds inconsistent value with the 0.5B model — often no gain after LLM compression

**Recommendation**: Use **conservative** as default, offer **rules-only** as safe mode


---

### Output Token Test — "Be Concise" Instruction (2026-04-20)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5:0.5b (397MB) |
| Compression prompt | conservative |
| Bench model (responses) | qwen2.5 (7B) |
| Prompts | 3 English |

| Variant | Avg Input | Avg Output | Avg Total | Savings |
|---------|-----------|------------|-----------|--------|
| 1. Original (verbose) | 48 | 201 | 249 | baseline |
| 2. Compressed (rules+LLM) | 32 | 201 | 233 | 6% |
| 3. Compressed + shorthand | 29 | 161 | 190 | 24% |
| 4. Original + 'be concise' | 59 | 66 | 125 | 50% |
| 5. Compressed + 'be concise' | 43 | 64 | 107 | 57% |
| 6. Shorthand + 'be concise' | 40 | 55 | 95 | 62% |

```mermaid
xychart-beta
    title "Total Tokens by Strategy (input + output, avg across 3 prompts)"
    x-axis ["Original", "Compressed", "Comp+short", "Orig+concise", "Comp+concise", "Short+concise"]
    y-axis "Avg Total Tokens" 0 --> 260
    bar [249, 233, 190, 125, 107, 95]
```

```mermaid
xychart-beta
    title "Input vs Output Tokens: Where Do Savings Come From?"
    x-axis ["Original", "Compressed", "Comp+short", "Orig+concise", "Comp+concise", "Short+concise"]
    y-axis "Tokens" 0 --> 210
    bar [48, 32, 29, 59, 43, 40]
    line [201, 201, 161, 66, 64, 55]
```

> Bars = Avg Input Tokens | Line = Avg Output Tokens

**Key Insight:** Compression alone (variant 2) barely reduces total cost (6%) because
LLMs always fill their output window. The "be concise" instruction (variant 4) cuts output
from 201 → 66 tokens — a **67% reduction** on the response side. Combining both (variant 5)
gives **57% total savings** with reliable output quality.

Shorthand (variant 6) squeezes out 62% total but the model sometimes misunderstands
the abbreviated input (see Prompt 1 where output was garbage). Not recommended as default.

---

## Rules & Configuration

These are the established rules based on all experiments:

| Rule | Value | Rationale |
|------|-------|-----------|
| Default compression prompt | **code-prompt** (for code), **conservative** (general) | Best consistency |
| Safety floor | **25%** min compression ratio | Prevents garbled output (Prompt 4 LRU incident) |
| Shorthand | **off by default** | 0.5B model makes it unreliable |
| "Be concise" suffix | **on by default** | #1 lever for total savings |
| Pipeline model | **qwen2.5:0.5b** (397MB) | Sufficient quality, fast, lightweight |
| Translation | **LibreTranslate** preferred | Dedicated engine, no model needed |
| Token counter | **tiktoken o200k_base** | Matches GPT-4o pricing |

---

## Conclusions

```mermaid
xychart-beta
    title "Recommended Configs: Total Token Savings"
    x-axis ["rules-only (safe)", "code-prompt (code)", "conserv+concise (general)", "shorthand+concise (max)"]
    y-axis "Total Savings %" 0 --> 65
    bar [20, 24, 57, 62]
```

1. **Best default config**: conservative compression + "be concise" suffix → **57% total savings**
2. **For code prompts**: use `PROMPT_CODE` + 25% floor → **24% total savings, 86.9% sim, min 84.7%**
3. **Safe fallback**: rules-only compression (no LLM) → **20% input savings, 96.5% similarity**
4. **Pipeline model**: qwen2.5:0.5b (397MB) is sufficient for compression tasks
5. **"Be concise" is the #1 lever** — it alone saves more than all input compression combined
6. **Safety floor is essential** — without it, the 0.5B model sometimes destroys meaning
7. **Shorthand is unreliable** with 0.5B model — skip by default, offer as experimental option
8. **Translation to English** saves 10-25% additional tokens for non-English users (on top of compression)
9. **Output savings vary by prompt type** — "how to do X" questions benefit most from "be concise" (LLM gives code not prose); conceptual questions see less output reduction


---

### Code Prompt A/B Test (2026-04-20)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5:0.5b (397MB) |
| Bench model | qwen2.5 (7B) |
| Prompts | 5 coding prompts |
| Concise suffix | Yes |

| Variant | Avg Input Sav | Avg Output Sav | Avg Total Sav | Avg Resp Sim |
|---------|---------------|----------------|---------------|-------------|
| conservative (no floor) | 32% | 26% | 27% | 81.1% |
| conservative + 25% floor | 29% | 27% | 28% | 87.3% |
| code-prompt + 25% floor | 33% | 23% | 24% | 86.9% |

```mermaid
xychart-beta
    title "Code A/B: Total Savings vs Response Similarity"
    x-axis ["no floor", "with floor", "code-prompt"]
    y-axis "%" 0 --> 100
    bar [27, 28, 24]
    line [81, 87, 87]
```

> Bars = Avg Total Savings | Line = Avg Response Similarity

```mermaid
xychart-beta
    title "Code A/B: Worst-Case Similarity (higher = safer)"
    x-axis ["no floor", "with floor", "code-prompt"]
    y-axis "Min Similarity %" 0 --> 100
    bar [59, 77, 85]
```

> The safety floor and code-prompt prevent catastrophic meaning loss.

**Per-prompt detail:**

| # | Variant | Orig | Opt | Savings | Resp Sim |
|---|---------|------|-----|---------|----------|
| 1 | conservative (no floor) | 351 | 200 | 43% | 81.8% |
| 2 | conservative (no floor) | 356 | 346 | 3% | 87.9% |
| 3 | conservative (no floor) | 364 | 61 | 83% | 58.6% |
| 4 | conservative (no floor) | 358 | 344 | 4% | 91.3% |
| 5 | conservative (no floor) | 358 | 347 | 3% | 85.9% |
| 1 | conservative + 25% floor | 352 | 343 | 3% | 85.3% |
| 2 | conservative + 25% floor | 353 | 294 | 17% | 89.8% |
| 3 | conservative + 25% floor | 363 | 113 | 69% | 89.4% |
| 4 | conservative + 25% floor | 355 | 351 | 1% | 95.6% |
| 5 | conservative + 25% floor | 356 | 184 | 48% | 76.6% |
| 1 | code-prompt + 25% floor | 352 | 333 | 5% | 85.8% |
| 2 | code-prompt + 25% floor | 359 | 188 | 48% | 90.2% |
| 3 | code-prompt + 25% floor | 364 | 140 | 62% | 84.7% |
| 4 | code-prompt + 25% floor | 351 | 351 | 0% | 88.0% |
| 5 | code-prompt + 25% floor | 356 | 331 | 7% | 85.7% |


---

### Scale Test — 150 Stack Overflow Questions (2026-04-21)

| Parameter | Value |
|-----------|-------|
| Pipeline model | qwen2.5:0.5b (397MB) |
| Compression prompt | code-prompt |
| Safety floor | 25% |
| Shorthand | off |
| Corpus | 150 real Stack Overflow questions |

| Metric | Savings | Similarity |
|--------|---------|------------|
| Mean | 40.0% | 85.5% |
| Median | 45.5% | 86.3% |
| P10 | 2.0% | 73.0% |
| P90 | 70.0% | 100.0% |
| Min | 0% | 45.0% |
| Max | 76% | 100.0% |

LLM compression skipped by safety floor: 28/150

```mermaid
xychart-beta
    title "150 SO Questions: Savings Distribution"
    x-axis ["0-10", "10-20", "20-30", "30-40", "40-50", "50-60", "60-70", "70-80", "80-90", "90-100"]
    y-axis "# of prompts" 0 --> 38
    bar [33, 5, 15, 15, 14, 24, 27, 17, 0, 0]
```

```mermaid
xychart-beta
    title "150 SO Questions: Similarity Distribution"
    x-axis ["0-50", "50-60", "60-70", "70-80", "80-90", "90-100"]
    y-axis "# of prompts"
    bar [1, 1, 11, 30, 59, 30]
```
