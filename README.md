<div align="center">

# 🧠 TokenMaximizer

### 💸 Save tokens. Cut costs. Keep the meaning.

**An open-source prompt optimizer that reduces LLM API costs through
automatic translation to English and intelligent prompt compression.**

[![CI](https://github.com/Hy0g0/Token-maximizer/actions/workflows/ci.yml/badge.svg)](https://github.com/Hy0g0/Token-maximizer/actions/workflows/ci.yml)
[![Release](https://github.com/Hy0g0/Token-maximizer/actions/workflows/release.yml/badge.svg)](https://github.com/Hy0g0/Token-maximizer/actions/workflows/release.yml)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)

</div>

---

## ❓ Why?

We ran benchmarks across 12 languages and 3 tokenizers. The results were clear:

| Language | Extra tokens vs English (GPT-4o) |
|----------|----------------------------------|
| 🇸🇦 Arabic | +21% |
| 🇨🇳 Chinese | +25% |
| 🇪🇸 Spanish / 🇧🇷 Portuguese | +36% |
| 🇩🇪 German | +46% |
| 🇫🇷 French | +50% |
| 🇷🇺 Russian | +54% |
| 🇹🇷 Turkish | +57% |
| 🇮🇳 Hindi | +71% |
| 🇯🇵 Japanese | +93% |

**🏆 English is the most token-efficient language for every major LLM tokenizer.**
Non-English users overpay by 21–93% on every API call.

On top of that, most prompts contain filler — politeness markers, redundant qualifiers,
verbose constructions — that cost tokens without adding meaning.

TokenMaximizer fixes both problems.

---

## ⚙️ How It Works

```
User prompt (any language)
        │
        ▼
  🔍 Detect        Language detection (LibreTranslate)
        │
        ▼
  🌐 Translate     Non-English → English (LibreTranslate / Ollama)
        │
        ▼
  ✂️ Rules          Strip filler, politeness, verbose constructions
        │
        ▼
  🤖 LLM Compress  AI-powered rewrite (code-aware, 25% safety floor)
        │
        ▼
  🎯 Be Concise    Append output-reduction instruction
        │
        ▼
  ✅ Optimized English prompt (fewer tokens, same meaning)
```

### 📊 Benchmark Results (qwen2.5:0.5b — 397MB)

**Scale test — 150 real Stack Overflow questions:**

| Metric | Value |
|--------|-------|
| 📥 Mean input token savings | **40%** |
| 📏 Mean semantic similarity | **85.5%** |
| 🛡️ Safety floor activations | 6% of prompts |
| 📉 Total tokens saved (input + "be concise" output) | **~60%** |

**Multi-language pipeline test:**

| Source Language | Avg Token Savings | Semantic Similarity |
|----------------|-------------------|---------------------|
| 🇬🇧 English | 52% | 80% |
| 🇫🇷 French | 74% | 60% |
| 🇪🇸 Spanish | 65% | 57% |
| 🇩🇪 German | 65% | 54% |
| 🇷🇺 Russian | 66% | 50% |

> 💡 The entire pipeline runs on a **397MB model** — no cloud APIs needed.
> The "be concise" suffix alone cuts output tokens by **60%+**.
> See [`results/COMPARISONS.md`](results/COMPARISONS.md) for all experiments.

---

## 🚀 Quick Start

### Prerequisites

- **Node.js 20+**
- **Ollama** running locally with models pulled (`ollama pull qwen2.5:0.5b` + `ollama pull nomic-embed-text`)
- **LibreTranslate** (optional, for translation): `docker run -d -p 5000:5000 libretranslate/libretranslate`

### Install

#### Option A — Standalone binary (no Node.js required)

Download the binary for your platform from the [latest release](https://github.com/Hy0g0/Token-maximizer/releases/latest):

```bash
# macOS (Apple Silicon) — replace the suffix for your platform:
#   macos-x64 / macos-arm64 / linux-x64 / linux-arm64 / win-x64.exe
curl -L https://github.com/Hy0g0/Token-maximizer/releases/latest/download/tshrink-macos-arm64 -o tshrink
chmod +x tshrink && ./tshrink --help
```

#### Option B — npm tarball (Node.js 20+ required)

```bash
npm install -g https://github.com/Hy0g0/Token-maximizer/releases/latest/download/tshrink.tgz
```

#### Option C — VS Code / Cursor extension

```bash
curl -LO https://github.com/Hy0g0/Token-maximizer/releases/latest/download/tshrink-vscode.vsix
code   --install-extension tshrink-vscode.vsix    # VS Code
cursor --install-extension tshrink-vscode.vsix    # Cursor
```

Then open the command palette (`⌘⇧P` / `Ctrl+Shift+P`) and search for **TokenMaximizer**.
See [`extension/README.md`](extension/README.md) for the full command list and settings.

#### Option D — From source (for development)

```bash
git clone git@github.com:Hy0g0/Token-maximizer.git
cd Token-maximizer
npm install
cp .env.example .env
npm run build
npm link          # makes 'tshrink' available globally
```

### 💻 CLI Usage

```bash
# Optimize a prompt directly
tshrink "Could you please write a Python function that sorts a list? Thanks!"

# Pipe from stdin
echo "Explain how async/await works in JavaScript" | tshrink

# Read from file
tshrink -f prompt.txt

# Verbose mode — see every pipeline stage
tshrink -v "Please refactor this function to use dependency injection"

# JSON output for programmatic use
tshrink --json "Explain React hooks"

# Copy optimized prompt to clipboard
tshrink -c "Write unit tests for my auth module"

# Rules-only (no LLM, fast)
tshrink --no-llm "Could you please explain the difference between let and const?"

# Fully offline — no Ollama or LibreTranslate needed (rules + concise suffix only)
tshrink --offline "I was wondering if you could explain async/await."

# Choose compression strategy
tshrink -s conservative "Please write a REST API for user management"
tshrink -s aggressive "I was wondering if you could help me debug this issue"

# Health-check your local services
tshrink doctor
```

**`compress` command options** (default subcommand):

| Flag | Description |
|------|-------------|
| `-s, --strategy <name>` | `code` (default), `aggressive`, `conservative`, `minimal` |
| `-v, --verbose` | Show pipeline stages, token counts, warnings, cache status |
| `--json` | Output full result as JSON |
| `-f, --file <path>` | Read prompt from file |
| `-c, --copy` | Copy result to clipboard |
| `--no-llm` | Skip LLM compression (rules only, instant) |
| `--no-translate` | Skip language translation |
| `--no-concise` | Skip "be concise" suffix |
| `--no-cache` | Bypass the in-memory LRU cache for this call |
| `--offline` | Shortcut for `--no-llm --no-translate` (works without Ollama / LibreTranslate) |
| `--shorthand` | Enable shorthand abbreviation |

**`doctor` command** — checks tiktoken, Ollama and LibreTranslate, reports latency, and tells you which models are pulled. Exits non-zero if any service is unreachable so it can be wired into pre-flight scripts:

```bash
tshrink doctor              # human-readable
tshrink doctor --json       # machine-readable
```

### 🛡️ Reliability

The pipeline degrades gracefully when external services are flaky:

- All Ollama / LibreTranslate calls **retry transient failures** (timeouts, ECONNREFUSED, 5xx) with exponential backoff (250 ms → 2 s, up to 2 retries).
- If a service stays unreachable, the corresponding stage is **skipped** with a warning in `result.warnings` rather than throwing — so a `tshrink` call with `--offline` works even if you've never installed Ollama, and a regular call still returns a (less compressed) result if Ollama is down.
- Identical inputs are served from an in-memory **LRU cache** (`cacheCapacity: 256` by default, set to `0` to disable, or use `--no-cache` per call). The cache key includes input + every option that influences the output.

### 🧪 Run Benchmarks

```bash
# 🧪 Full compression pipeline benchmark
npm run bench:compress

# 🔬 A/B test compression prompt strategies
npm run bench:ab

# 💻 Code-focused compression test
npm run bench:code

# 📦 Large-scale test (150 Stack Overflow questions)
npm run bench:scale

# 📈 Phase 1 research benchmarks
npm run bench:density
npm run bench:roundtrip
npm run bench:langs

# 📝 Generate markdown report with charts
npm run report
```

---

## 🏗️ Architecture

```
src/
  cli.ts                   # 💻 CLI entry point (tshrink)
  pipeline.ts              # 🔄 Main optimization pipeline
  detector.ts              # 🔍 Language detection (LibreTranslate /detect)
  compressor/
    rules.ts               # ✂️ Rule-based filler stripping (deterministic)
    llm.ts                 # 🤖 LLM-powered compression (code-aware prompt)
    shorthand.ts           # ⚡ Abbreviation/shorthand (optional, off by default)
  tokenizers/
    tiktoken.ts            # 🪙 OpenAI tokenizer (local WASM)
    ollama.ts              # 🦙 Ollama model tokenizer
  translators/
    libretranslate.ts      # 🌐 LibreTranslate (dedicated translation)
    ollama.ts              # 🦙 Ollama LLM translation (fallback)
  embeddings/
    ollama.ts              # 📐 Embedding vectors for similarity scoring
  ollama-chat.ts           # 🔗 Shared Ollama chat helper
  retry.ts                 # 🔁 Exponential-backoff retry for transient failures
  cache.ts                 # 💾 LRU prompt cache
  doctor.ts                # 🩺 Health-check Ollama / LibreTranslate / tiktoken
  similarity.ts            # 📏 Cosine similarity
  config.ts                # ⚙️ Environment config
benchmarks/
  lib/shared.ts            # 🛠️ Shared benchmark utilities
  *.ts                     # 🧪 Individual benchmark scripts
tests/
  rules.test.ts            # ✅ Rule compressor unit tests
  similarity.test.ts       # ✅ Cosine similarity unit tests
  tokenizer.test.ts        # ✅ Tiktoken tokenizer tests
  pipeline.test.ts         # ✅ Offline pipeline integration tests
  cli.test.ts              # ✅ CLI smoke tests
hooks/
  claude-code-hook.sh      # 🔌 Claude Code UserPromptSubmit hook
  tshrink-pipe.sh          # 🔗 Shell pipe helper
scripts/
  build-tarball.mjs        # 📦 Builds the distributable npm tarball
  build-binaries.mjs       # 🖥️  Builds standalone binaries via @yao-pkg/pkg
extension/
  src/extension.ts         # 🧩 VS Code / Cursor extension entry
  esbuild.config.mjs       # 📦 Bundles extension to a single .cjs
  package.json             # Extension manifest (commands, settings, menus)
  README.md                # Marketplace listing
.github/workflows/
  ci.yml                   # 🤖 Test + typecheck on every PR/push
  release.yml              # 🚀 Auto-release on package.json version bump
corpus/                    # 📄 Test prompts
results/                   # 📊 Benchmark output + reports
```

---

## 🔌 Integrations

### 🧩 VS Code / Cursor extension

Install the `.vsix` from the [latest release](https://github.com/Hy0g0/Token-maximizer/releases/latest):

```bash
curl -LO https://github.com/Hy0g0/Token-maximizer/releases/latest/download/tshrink-vscode.vsix
code   --install-extension tshrink-vscode.vsix    # VS Code
cursor --install-extension tshrink-vscode.vsix    # Cursor
```

Then use the command palette:

- `TokenMaximizer: Compress Selection` — replace the selection with the optimized version
- `TokenMaximizer: Compress Entire File`
- `TokenMaximizer: Preview Selection` — side-by-side webview with per-stage token counts
- `TokenMaximizer: Copy Optimized Selection to Clipboard`

A status bar item shows the live token count of your selection (or the whole file). Click it for a quick action menu. Defaults are fully offline (rules + concise suffix only); flip `tshrink.skipLlm` / `tshrink.skipTranslation` in settings to opt into the LLM and translation stages. Full details in [`extension/README.md`](extension/README.md).

### Claude Code Hook

TokenMaximizer can run automatically on every prompt you submit in Claude Code.
It adds token savings info as context without modifying your prompt.

Add to `~/.claude/settings.json` or `.claude/settings.json`:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "/path/to/Token-maximizer/hooks/claude-code-hook.sh"
          }
        ]
      }
    ]
  }
}
```

### Shell Pipe (any LLM CLI)

Compress prompts before piping to any LLM:

```bash
# Claude Code headless
tshrink "Could you please write a sorting algorithm?" | claude -p

# Ollama
tshrink "Explain React hooks in detail please" | ollama run qwen2.5

# Any CLI that reads stdin
tshrink -f prompt.txt | your-llm-cli
```

Add a shell alias for convenience:

```bash
# ~/.zshrc or ~/.bashrc
alias tp='tshrink'
```

---

## 🔬 Research: Why Not Translate Away From English?

Our Phase 1 research tested the popular hypothesis that Chinese characters
encode more meaning per token, so translating *to* Chinese would save tokens.

**❌ The data disproved this.** While Chinese uses 69% fewer characters,
BPE tokenizers are so heavily optimized for English that Chinese text
actually costs 22–68% *more* tokens. This held true across tiktoken
(OpenAI), and qwen2.5's native tokenizer.

Full results are in [`results/REPORT.md`](results/REPORT.md).

---

## 🚀 Releases & CI/CD

This project uses GitHub Actions for both continuous integration and automated releases.

### Continuous Integration (`.github/workflows/ci.yml`)

Runs on every PR and push to `main`:

- ✅ TypeScript typecheck (`tsc --noEmit`)
- ✅ Unit & integration tests (`node:test` via `tsx`) — 40+ assertions across rule compression, similarity, tokenizers, the offline pipeline and the CLI
- ✅ Verifies the production bundle builds and runs end-to-end (no Ollama / LibreTranslate required)

### Continuous Deployment (`.github/workflows/release.yml`)

The single source of truth for the version is the `version` field in `package.json`. The release pipeline:

1. **On every push to `main`** — diffs the new vs previous `package.json`. If the version changed, a release is triggered.
2. **Builds four artifact types** (filenames are unversioned so `releases/latest/download/...` URLs stay stable):
   - 📦 npm-installable tarball (~40 KB) — `tshrink.tgz`
   - 🖥️  Standalone binaries (~50–65 MB each) — `tshrink-{macos,linux}-{x64,arm64}` and `tshrink-win-x64.exe`, built with `@yao-pkg/pkg`
   - 🧩 VS Code / Cursor extension (~17 KB) — `tshrink-vscode.vsix`
3. **Tags & publishes**:
   - Creates a git tag `vX.Y.Z`
   - Creates a GitHub Release with all artifacts attached and ready-to-paste install commands

#### Cutting a release

```bash
# Bump the version (patch / minor / major)
npm version patch                 # 0.1.0 -> 0.1.1
git push origin main --follow-tags
# The release workflow detects the bump, builds artifacts, tags & publishes.
```

You can also trigger a release manually via **Actions → Release → Run workflow**.

### Local artifact builds

```bash
npm run bundle             # esbuild -> dist/bundle/tshrink.cjs (~160 KB)
npm run package:tarball    # -> dist/tarball/tshrink.tgz
npm run package:binaries   # -> dist/binaries/tshrink-{platform}-{arch}
npm run package:all        # all of the above
```

---

## 🗺️ Roadmap

- [x] 🔬 Phase 1 — Benchmarking & research (hypothesis disproven)
- [x] 🔄 Phase 2 — Translation + compression pipeline
- [x] ⚡ Phase 2.5 — Shorthand compression (LLM abbreviation)
- [x] 🏋️ Phase 2.6 — Lightweight model (qwen2.5:0.5b, 397MB) for pipeline
- [x] 🎛️ Phase 2.7 — Parameter tuning ([results](results/COMPARISONS.md))
- [x] 🎯 Phase 2.8 — "Be concise" stage + code-aware defaults
- [x] 💻 Phase 3 — CLI tool (`tshrink`)
- [x] 🔌 Phase 3.5 — Claude Code hook + shell integration
- [x] 🚀 Phase 4.1 — CI (tests + typecheck) + CD (auto-release on `package.json` version bump)
- [x] 🧩 Phase 4 — VS Code / Cursor extension ([details](extension/README.md))
- [x] 🛡️ Phase 4.2 — Hardening: LRU cache, retry-with-backoff, graceful degradation, `tshrink doctor`
- [ ] 🔁 Phase 5 — Recursive conversation summarizer
- [ ] 🛒 Phase 5.1 — Publish extension to the VS Code marketplace + Open VSX

---

## 📜 License

MIT

<div align="center">

*🌍 Built with the belief that you shouldn't pay more tokens just because you don't speak English.*

</div>
