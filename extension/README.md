# 🧠 TokenMaximizer for VS Code / Cursor

> Compress LLM prompts inside your editor — save tokens without losing meaning.

Brings the [`tshrink`](https://github.com/Hy0g0/Token-maximizer) prompt-optimization pipeline directly into VS Code and Cursor.

## ✨ What it does

Strips filler, redundant qualifiers, verbose constructions and trailing pleasantries from any selected text, then optionally translates non-English prompts to English and runs an LLM compression pass — all without leaving your editor.

On a corpus of 150 real Stack Overflow questions, the pipeline saves **~40 % of input tokens** while preserving **~85 % semantic similarity**.

## 🚀 Commands

Open the command palette (`⌘⇧P` / `Ctrl+Shift+P`) and search for **TokenMaximizer**:

| Command | What it does |
|---|---|
| `TokenMaximizer: Compress Selection` | Replaces the selected text with the optimized version |
| `TokenMaximizer: Compress Entire File` | Replaces the whole file content |
| `TokenMaximizer: Preview Selection` | Opens a side-by-side webview: original ↔ optimized + per-stage token counts |
| `TokenMaximizer: Copy Optimized Selection to Clipboard` | Compresses without modifying your document |

There's also a **status bar item** showing the live token count of your current selection (or whole file if nothing's selected). Click it for the action menu.

## ⚙️ Settings

All settings live under `tshrink.*` in your VS Code preferences.

| Setting | Default | Description |
|---|---|---|
| `tshrink.strategy` | `code` | LLM compression strategy: `code` / `aggressive` / `conservative` / `minimal` |
| `tshrink.skipLlm` | `true` | Skip the LLM stage (extension works fully offline by default) |
| `tshrink.skipTranslation` | `true` | Skip language detection + translation (offline by default) |
| `tshrink.skipConcise` | `false` | Skip the `Be concise.` suffix |
| `tshrink.shorthand` | `false` | Enable aggressive abbreviation pass |
| `tshrink.ollamaHost` | `http://localhost:11434` | Used when `skipLlm` is `false` |
| `tshrink.ollamaModel` | `qwen2.5:0.5b` | Pipeline LLM (only ~400 MB) |
| `tshrink.libreTranslateUrl` | `http://localhost:5000` | Used when `skipTranslation` is `false` |
| `tshrink.statusBar.enabled` | `true` | Show live token count in the status bar |

### Going beyond rules-only

The defaults give you instant, zero-setup rule-based compression. To unlock LLM compression and translation:

1. **Ollama** — install [Ollama](https://ollama.com/) and pull the small model:
   ```bash
   ollama pull qwen2.5:0.5b
   ```
   Then set `tshrink.skipLlm` to `false`.

2. **LibreTranslate** (optional, for non-English prompts) —
   ```bash
   docker run -d -p 5000:5000 libretranslate/libretranslate
   ```
   Then set `tshrink.skipTranslation` to `false`.

## 🔬 What gets compressed

Examples of what the rules-only mode catches (no setup required):

| Before | After |
|---|---|
| "Could you please refactor this function?" | "Refactor this function?" |
| "I was wondering if you could explain async/await" | "Explain async/await" |
| "Refactor this in order to make it cleaner" | "Refactor this to make it cleaner" |
| "This is very really important" | "This is important" |
| "Help me debug this. Thanks in advance." | "Help me debug this." |

Every prompt also gets a trailing `Be concise.` line by default — in benchmarks this cuts LLM output tokens by **60 %+** on its own.

## 📦 Source

[github.com/Hy0g0/Token-maximizer](https://github.com/Hy0g0/Token-maximizer)

Released under the MIT License.
