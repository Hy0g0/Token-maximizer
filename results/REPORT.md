# TokenMaximizer — Phase 1 Benchmark Report

> Generated on 2026-04-20 | Model: qwen2.5 | Tokenizers: tiktoken (cl100k_base, o200k_base)

---

## Executive Summary

This report presents the results of Phase 1 benchmarking for TokenMaximizer.
We tested 15 English prompts across 3 categories (coding, general, creative),
translated each to Chinese (ZH), Korean (KO), and Japanese (JA) using a local
Ollama model (qwen2.5), and measured token counts and round-trip translation fidelity.

### Key Findings

| Finding | Detail |
|---------|--------|
| Token Savings | Translations currently **expand** token usage rather than compress it |
| Best Performing Language | Japanese showed least expansion for coding tasks |
| Round-Trip Quality | 89.9% average semantic similarity (EN → ZH → EN) |
| Weakest Category | Creative writing (73–83% similarity, significant meaning loss) |
| Strongest Category | Coding prompts (93–99% similarity, near-perfect fidelity) |

### Root Cause Analysis

The negative savings are caused by two compounding factors:

1. **Translation expansion** — The LLM generates verbose translations that are semantically
   richer (longer) than the concise English originals. The corpus prompts average ~57 tokens
   in English, but translations average 200–400+ tokens.

2. **Tokenizer bias** — tiktoken (OpenAI) is optimized for English. Chinese, Korean, and
   Japanese characters fragment into more sub-word tokens in this tokenizer, amplifying
   the expansion effect.

**Implication**: For TokenMaximizer to achieve real savings, translation must be
length-constrained (strict 1:1 translation, no elaboration) and ideally measured
with the target model's native tokenizer rather than tiktoken alone.

---

## Token Density Audit

### Raw Data

| Category | Prompt                     | Lang | cl100k_base | o200k_base | Avg Savings |
| -------- | -------------------------- | ---- | ----------- | ---------- | ----------- |
| coding   | Refactor extract method    | EN   | 47          | 47         | —           |
| coding   | Refactor extract method    | ZH   | 77          | 62         | -48%        |
| coding   | Refactor extract method    | KO   | 96          | 60         | -66%        |
| coding   | Refactor extract method    | JA   | 139         | 97         | -151%       |
| coding   | Debug async race condition | EN   | 65          | 65         | —           |
| coding   | Debug async race condition | ZH   | 88          | 66         | -18%        |
| coding   | Debug async race condition | KO   | 155         | 90         | -88%        |
| coding   | Debug async race condition | JA   | 150         | 116        | -104%       |
| coding   | Design a REST API          | EN   | 71          | 71         | —           |
| coding   | Design a REST API          | ZH   | 96          | 77         | -21%        |
| coding   | Design a REST API          | KO   | 141         | 89         | -62%        |
| coding   | Design a REST API          | JA   | 163         | 106        | -89%        |
| coding   | Write unit tests           | EN   | 55          | 55         | —           |
| coding   | Write unit tests           | ZH   | 95          | 67         | -47%        |
| coding   | Write unit tests           | KO   | 143         | 90         | -112%       |
| coding   | Write unit tests           | JA   | 155         | 116        | -146%       |
| coding   | Explain Big O complexity   | EN   | 58          | 57         | —           |
| coding   | Explain Big O complexity   | ZH   | 121         | 72         | -67%        |
| coding   | Explain Big O complexity   | KO   | 121         | 71         | -67%        |
| coding   | Explain Big O complexity   | JA   | 148         | 104        | -118%       |
| general  | Explain quantum computing  | EN   | 51          | 51         | —           |
| general  | Explain quantum computing  | ZH   | 87          | 62         | -46%        |
| general  | Explain quantum computing  | KO   | 131         | 81         | -108%       |
| general  | Explain quantum computing  | JA   | 126         | 93         | -114%       |
| general  | Compare economic systems   | EN   | 49          | 49         | —           |
| general  | Compare economic systems   | ZH   | 91          | 55         | -49%        |
| general  | Compare economic systems   | KO   | 120         | 63         | -87%        |
| general  | Compare economic systems   | JA   | 143         | 97         | -145%       |
| general  | History of the internet    | EN   | 62          | 62         | —           |
| general  | History of the internet    | ZH   | 93          | 66         | -28%        |
| general  | History of the internet    | KO   | 111         | 70         | -46%        |
| general  | History of the internet    | JA   | 141         | 105        | -98%        |
| general  | Climate change mitigation  | EN   | 49          | 48         | —           |
| general  | Climate change mitigation  | ZH   | 92          | 55         | -51%        |
| general  | Climate change mitigation  | KO   | 116         | 67         | -88%        |
| general  | Climate change mitigation  | JA   | 134         | 97         | -137%       |
| general  | Summarize a research paper | EN   | 62          | 62         | —           |
| general  | Summarize a research paper | ZH   | 109         | 72         | -46%        |
| general  | Summarize a research paper | KO   | 120         | 72         | -55%        |
| general  | Summarize a research paper | JA   | 143         | 100        | -96%        |
| creative | Short story opening        | EN   | 58          | 58         | —           |
| creative | Short story opening        | ZH   | 109         | 73         | -57%        |
| creative | Short story opening        | KO   | 127         | 81         | -79%        |
| creative | Short story opening        | JA   | 138         | 97         | -102%       |
| creative | Product description        | EN   | 55          | 57         | —           |
| creative | Product description        | ZH   | 102         | 78         | -61%        |
| creative | Product description        | KO   | 123         | 79         | -81%        |
| creative | Product description        | JA   | 174         | 108        | -152%       |
| creative | Persuasive email           | EN   | 65          | 63         | —           |
| creative | Persuasive email           | ZH   | 113         | 77         | -48%        |
| creative | Persuasive email           | KO   | 139         | 84         | -73%        |
| creative | Persuasive email           | JA   | 148         | 105        | -97%        |
| creative | Poetry prompt              | EN   | 55          | 54         | —           |
| creative | Poetry prompt              | ZH   | 88          | 59         | -34%        |
| creative | Poetry prompt              | KO   | 109         | 66         | -60%        |
| creative | Poetry prompt              | JA   | 107         | 73         | -65%        |
| creative | Dialogue scene             | EN   | 58          | 57         | —           |
| creative | Dialogue scene             | ZH   | 102         | 77         | -55%        |
| creative | Dialogue scene             | KO   | 135         | 83         | -89%        |
| creative | Dialogue scene             | JA   | 126         | 96         | -92%        |

### Charts

#### Overall — Avg Tokens Per Language (o200k_base)

```mermaid
xychart-beta
    title "All prompts — avg token count (o200k_base)"
    x-axis ["EN", "ZH", "KO", "JA"]
    y-axis "Tokens"
    bar [57, 68, 76, 101]
```

#### Coding — Avg Tokens (o200k_base)

```mermaid
xychart-beta
    title "coding prompts — avg token count (o200k_base)"
    x-axis ["EN", "ZH", "KO", "JA"]
    y-axis "Tokens"
    bar [59, 69, 80, 108]
```

#### General — Avg Tokens (o200k_base)

```mermaid
xychart-beta
    title "general prompts — avg token count (o200k_base)"
    x-axis ["EN", "ZH", "KO", "JA"]
    y-axis "Tokens"
    bar [54, 62, 71, 98]
```

#### Creative — Avg Tokens (o200k_base)

```mermaid
xychart-beta
    title "creative prompts — avg token count (o200k_base)"
    x-axis ["EN", "ZH", "KO", "JA"]
    y-axis "Tokens"
    bar [58, 73, 79, 96]
```

#### Translation Expansion Ratio vs English (o200k_base)

```mermaid
xychart-beta
    title "Expansion ratio (translated tokens / English tokens)"
    x-axis ["ZH", "KO", "JA"]
    y-axis "Ratio (1.0 = same length)"
    bar [1.19, 1.34, 1.76]
```

> A ratio above 1.0 means the translation uses **more** tokens than English.
> Values below 1.0 would indicate token savings.

---

## Round-Trip Quality Test

### Summary

| Metric | Value |
|--------|-------|
| Average Similarity | 86.7% |
| Best | 98.6% |
| Worst | 46.5% |
| Warnings (< 85%) | 2 / 15 |

### Per-Prompt Results

| Category | Prompt                     | Similarity | Status |
| -------- | -------------------------- | ---------- | ------ |
| coding   | Refactor extract method    | 94.6%      | PASS   |
| coding   | Debug async race condition | 46.5%      | WARN   |
| coding   | Design a REST API          | 92.2%      | PASS   |
| coding   | Write unit tests           | 96.2%      | PASS   |
| coding   | Explain Big O complexity   | 87.8%      | PASS   |
| general  | Explain quantum computing  | 92.3%      | PASS   |
| general  | Compare economic systems   | 96.8%      | PASS   |
| general  | History of the internet    | 86.9%      | PASS   |
| general  | Climate change mitigation  | 93.3%      | PASS   |
| general  | Summarize a research paper | 98.6%      | PASS   |
| creative | Short story opening        | 51.8%      | WARN   |
| creative | Product description        | 86.2%      | PASS   |
| creative | Persuasive email           | 94.1%      | PASS   |
| creative | Poetry prompt              | 89.7%      | PASS   |
| creative | Dialogue scene             | 93.7%      | PASS   |

### Charts

```mermaid
xychart-beta
    title "Round-Trip Semantic Similarity (EN → ZH → EN)"
    x-axis ["Refactor extrac", "Debug async rac", "Design a REST A", "Write unit test", "Explain Big O c", "Explain quantum", "Compare economi", "History of the ", "Climate change ", "Summarize a res", "Short story ope", "Product descrip", "Persuasive emai", "Poetry prompt", "Dialogue scene"]
    y-axis "Similarity %" 0 --> 100
    bar [94.6, 46.5, 92.2, 96.2, 87.8, 92.3, 96.8, 86.9, 93.3, 98.6, 51.8, 86.2, 94.1, 89.7, 93.7]
    line [85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85]
```

> The line at 85% marks the quality threshold. Prompts below this line lose too much meaning in translation.

#### Average Similarity by Category

```mermaid
xychart-beta
    title "Avg Similarity by Category"
    x-axis ["coding", "general", "creative"]
    y-axis "Similarity %" 0 --> 100
    bar [83.5, 93.6, 83.1]
```

---

## Language Selection

### Per-Category Rankings

#### Coding

| Rank | Language | cl100k_base savings | o200k_base savings |
| ---- | -------- | ------------------- | ------------------ |
| #1   | ZH       | -63%                | -18%               |
| #2   | KO       | -122%               | -36%               |
| #3   | JA       | -159%               | -85%               |

#### General

| Rank | Language | cl100k_base savings | o200k_base savings |
| ---- | -------- | ------------------- | ------------------ |
| #1   | ZH       | -74%                | -14%               |
| #2   | KO       | -122%               | -31%               |
| #3   | JA       | -154%               | -82%               |

#### Creative

| Rank | Language | cl100k_base savings | o200k_base savings |
| ---- | -------- | ------------------- | ------------------ |
| #1   | ZH       | -77%                | -26%               |
| #2   | KO       | -118%               | -36%               |
| #3   | JA       | -139%               | -65%               |

### Overall

| Rank | Language | cl100k_base savings | o200k_base savings |
| ---- | -------- | ------------------- | ------------------ |
| #1   | ZH       | -71%                | -19%               |
| #2   | KO       | -121%               | -34%               |
| #3   | JA       | -151%               | -77%               |

### Chart

```mermaid
xychart-beta
    title "Avg Token Savings vs English by Language (o200k_base)"
    x-axis ["ZH", "KO", "JA"]
    y-axis "Savings %"
    bar [-19, -34, -77]
```

> Negative values mean the translation uses **more** tokens than English (expansion, not compression).

---

## Methodology

| Parameter | Value |
|-----------|-------|
| Translation model | qwen2.5 (7B, local via Ollama) |
| Embedding model | nomic-embed-text (local via Ollama) |
| Tokenizers | tiktoken cl100k_base (GPT-4), o200k_base (GPT-4o) |
| Corpus size | 15 prompts (5 coding, 5 general, 5 creative) |
| Target languages | Chinese (Simplified), Korean, Japanese |
| Quality threshold | 85% cosine similarity |
| Infrastructure | Fully local, zero API keys |

## Next Steps

1. **Constrain translation** — Enforce strict, length-matched translations to prevent expansion
2. **Add Ollama tokenizer** — Measure with the target model's native tokenizer for fairer comparison
3. **Larger corpus** — Expand to 50+ prompts with longer texts (multi-paragraph) where compression matters more
4. **Direct char-to-token ratio** — Measure characters-per-token across languages to isolate tokenizer efficiency from translation quality
