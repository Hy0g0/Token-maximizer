import * as vscode from "vscode";
import { createPipeline, type PipelineOptions, type PipelineResult } from "../../src/pipeline.js";
import {
  PROMPT_AGGRESSIVE,
  PROMPT_CODE,
  PROMPT_CONSERVATIVE,
  PROMPT_MINIMAL,
} from "../../src/compressor/index.js";
import { setConfig } from "../../src/config.js";
import { createTiktokenTokenizer } from "../../src/tokenizers/tiktoken.js";

declare const __TSHRINK_VERSION__: string;
const VERSION = typeof __TSHRINK_VERSION__ !== "undefined" ? __TSHRINK_VERSION__ : "dev";

const TOKEN_KEY = "tiktoken/o200k_base";

const PROMPT_MAP: Record<string, string> = {
  code: PROMPT_CODE,
  aggressive: PROMPT_AGGRESSIVE,
  conservative: PROMPT_CONSERVATIVE,
  minimal: PROMPT_MINIMAL,
};

let statusBar: vscode.StatusBarItem | undefined;
let tokenizer: ReturnType<typeof createTiktokenTokenizer> | undefined;
let statusBarTimeout: NodeJS.Timeout | undefined;

function getOptions(): { config: ReturnType<typeof readSettings>; pipelineOpts: PipelineOptions } {
  const config = readSettings();
  setConfig({
    ollamaHost: config.ollamaHost,
    ollamaModel: config.ollamaModel,
    libreTranslateUrl: config.libreTranslateUrl,
  });
  const pipelineOpts: PipelineOptions = {
    skipLlm: config.skipLlm,
    skipTranslation: config.skipTranslation,
    skipConcise: config.skipConcise,
    skipShorthand: !config.shorthand,
  };
  return { config, pipelineOpts };
}

function readSettings() {
  const c = vscode.workspace.getConfiguration("tshrink");
  const strategy = c.get<string>("strategy", "code");
  return {
    strategy,
    systemPrompt: PROMPT_MAP[strategy] ?? PROMPT_CODE,
    skipLlm: c.get<boolean>("skipLlm", true),
    skipTranslation: c.get<boolean>("skipTranslation", true),
    skipConcise: c.get<boolean>("skipConcise", false),
    shorthand: c.get<boolean>("shorthand", false),
    ollamaHost: c.get<string>("ollamaHost", "http://localhost:11434"),
    ollamaModel: c.get<string>("ollamaModel", "qwen2.5:0.5b"),
    libreTranslateUrl: c.get<string>("libreTranslateUrl", "http://localhost:5000"),
    statusBarEnabled: c.get<boolean>("statusBar.enabled", true),
  };
}

async function runPipeline(text: string): Promise<PipelineResult> {
  const { config, pipelineOpts } = getOptions();
  const pipeline = createPipeline({
    llmSystemPrompt: config.systemPrompt,
    minCompressionRatio: 0.25,
  });
  return pipeline.optimize(text, pipelineOpts);
}

function getTokenizer() {
  tokenizer ??= createTiktokenTokenizer("o200k_base");
  return tokenizer;
}

function describeSavings(result: PipelineResult): string {
  const orig = result.stages[0].tokenCounts[TOKEN_KEY] ?? 0;
  const final = result.stages[result.stages.length - 1].tokenCounts[TOKEN_KEY] ?? 0;
  const pct = result.totalSavings[TOKEN_KEY] ?? 0;
  return `${orig} → ${final} tokens (saved ${pct}%)`;
}

async function withProgress<T>(title: string, task: () => Promise<T>): Promise<T> {
  return vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title, cancellable: false },
    task,
  );
}

function getEditorTextRange(editor: vscode.TextEditor, useSelection: boolean): {
  text: string;
  range: vscode.Range;
} {
  if (useSelection && !editor.selection.isEmpty) {
    return { text: editor.document.getText(editor.selection), range: editor.selection };
  }
  const fullRange = new vscode.Range(
    editor.document.positionAt(0),
    editor.document.positionAt(editor.document.getText().length),
  );
  return { text: editor.document.getText(), range: fullRange };
}

async function compressInEditor(useSelection: boolean) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("TokenMaximizer: open a file first.");
    return;
  }
  const { text, range } = getEditorTextRange(editor, useSelection);
  if (!text.trim()) {
    vscode.window.showWarningMessage("TokenMaximizer: nothing to compress.");
    return;
  }

  try {
    const result = await withProgress("TokenMaximizer: compressing…", () => runPipeline(text));
    await editor.edit((edit) => edit.replace(range, result.final));
    vscode.window.showInformationMessage(`✂️ ${describeSavings(result)}`);
    updateStatusBar(editor);
  } catch (err) {
    vscode.window.showErrorMessage(`TokenMaximizer: ${(err as Error).message}`);
  }
}

async function previewSelection() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("TokenMaximizer: open a file first.");
    return;
  }
  const { text } = getEditorTextRange(editor, true);
  if (!text.trim()) {
    vscode.window.showWarningMessage("TokenMaximizer: select some text first.");
    return;
  }

  try {
    const result = await withProgress("TokenMaximizer: analyzing…", () => runPipeline(text));
    showPreviewWebview(text, result);
  } catch (err) {
    vscode.window.showErrorMessage(`TokenMaximizer: ${(err as Error).message}`);
  }
}

async function copyOptimized() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage("TokenMaximizer: open a file first.");
    return;
  }
  const { text } = getEditorTextRange(editor, true);
  if (!text.trim()) {
    vscode.window.showWarningMessage("TokenMaximizer: select some text first.");
    return;
  }

  try {
    const result = await withProgress("TokenMaximizer: compressing…", () => runPipeline(text));
    await vscode.env.clipboard.writeText(result.final);
    vscode.window.showInformationMessage(`📋 Copied — ${describeSavings(result)}`);
  } catch (err) {
    vscode.window.showErrorMessage(`TokenMaximizer: ${(err as Error).message}`);
  }
}

function showPreviewWebview(original: string, result: PipelineResult) {
  const panel = vscode.window.createWebviewPanel(
    "tshrinkPreview",
    "TokenMaximizer · Preview",
    vscode.ViewColumn.Beside,
    { enableScripts: false, retainContextWhenHidden: false },
  );
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const stageRows = result.stages
    .map((s) => {
      const tok = s.tokenCounts[TOKEN_KEY] ?? 0;
      return `<tr><td>${escape(s.name)}</td><td style="text-align:right">${tok}</td></tr>`;
    })
    .join("");

  const orig = result.stages[0].tokenCounts[TOKEN_KEY] ?? 0;
  const final = result.stages[result.stages.length - 1].tokenCounts[TOKEN_KEY] ?? 0;
  const pct = result.totalSavings[TOKEN_KEY] ?? 0;
  const rules = result.rulesApplied.length
    ? `<p><b>Rules applied:</b> ${escape(result.rulesApplied.join(", "))}</p>`
    : "";

  panel.webview.html = /* html */ `<!doctype html>
<html><head><meta charset="utf-8"><title>TokenMaximizer Preview</title>
<style>
  body { font-family: var(--vscode-font-family); padding: 16px; color: var(--vscode-foreground); }
  h2 { margin-top: 0; }
  .summary { padding: 12px; background: var(--vscode-textBlockQuote-background); border-left: 4px solid var(--vscode-textBlockQuote-border); margin-bottom: 16px; }
  .col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  pre { background: var(--vscode-textCodeBlock-background); padding: 12px; border-radius: 4px; white-space: pre-wrap; word-break: break-word; }
  table { border-collapse: collapse; margin-top: 12px; }
  td, th { padding: 4px 12px; border-bottom: 1px solid var(--vscode-panel-border); }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 12px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); font-size: 0.85em; }
</style></head><body>
  <h2>🧠 TokenMaximizer · Preview <span class="badge">v${escape(VERSION)}</span></h2>
  <div class="summary">
    <p><b>${orig} → ${final} tokens</b> · saved <b>${pct}%</b> · detected language: <code>${escape(result.detectedLang.language)}</code></p>
    ${rules}
  </div>
  <div class="col">
    <div><h3>📥 Original</h3><pre>${escape(original)}</pre></div>
    <div><h3>📤 Optimized</h3><pre>${escape(result.final)}</pre></div>
  </div>
  <h3>🪜 Pipeline stages (o200k_base tokens)</h3>
  <table><thead><tr><th align="left">Stage</th><th align="right">Tokens</th></tr></thead><tbody>${stageRows}</tbody></table>
</body></html>`;
}

function updateStatusBar(editor?: vscode.TextEditor) {
  if (!statusBar) return;
  const config = readSettings();
  if (!config.statusBarEnabled) {
    statusBar.hide();
    return;
  }
  editor ??= vscode.window.activeTextEditor;
  if (!editor) {
    statusBar.hide();
    return;
  }

  const text = editor.selection.isEmpty
    ? editor.document.getText()
    : editor.document.getText(editor.selection);

  if (!text.trim()) {
    statusBar.hide();
    return;
  }

  if (statusBarTimeout) clearTimeout(statusBarTimeout);
  statusBarTimeout = setTimeout(async () => {
    try {
      const tok = await getTokenizer().countTokens(text);
      const scope = editor!.selection.isEmpty ? "file" : "sel";
      statusBar!.text = `$(symbol-numeric) ${tok} tokens (${scope})`;
      statusBar!.tooltip = "TokenMaximizer — click for actions";
      statusBar!.command = "tshrink.menu";
      statusBar!.show();
    } catch {
      statusBar!.hide();
    }
  }, 200);
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand("tshrink.compressSelection", () => compressInEditor(true)),
    vscode.commands.registerCommand("tshrink.compressFile", () => compressInEditor(false)),
    vscode.commands.registerCommand("tshrink.previewSelection", () => previewSelection()),
    vscode.commands.registerCommand("tshrink.copyOptimized", () => copyOptimized()),
    vscode.commands.registerCommand("tshrink.menu", async () => {
      const pick = await vscode.window.showQuickPick(
        [
          { label: "$(replace) Compress Selection", cmd: "tshrink.compressSelection" },
          { label: "$(file) Compress Entire File", cmd: "tshrink.compressFile" },
          { label: "$(eye) Preview Selection", cmd: "tshrink.previewSelection" },
          { label: "$(clippy) Copy Optimized", cmd: "tshrink.copyOptimized" },
        ],
        { placeHolder: "TokenMaximizer actions" },
      );
      if (pick) await vscode.commands.executeCommand(pick.cmd);
    }),
  );

  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  context.subscriptions.push(statusBar);

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => updateStatusBar()),
    vscode.window.onDidChangeTextEditorSelection((e) => updateStatusBar(e.textEditor)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const active = vscode.window.activeTextEditor;
      if (active && e.document === active.document) updateStatusBar(active);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("tshrink")) updateStatusBar();
    }),
  );

  updateStatusBar();
}

export function deactivate() {
  if (statusBarTimeout) clearTimeout(statusBarTimeout);
  statusBar?.dispose();
}
