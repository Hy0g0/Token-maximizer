#!/usr/bin/env bash
#
# Claude Code UserPromptSubmit hook for TokenMaximizer.
# Runs tshrink on every prompt and injects token savings info as context.
#
# Install: add to ~/.claude/settings.json or .claude/settings.json:
#
#   {
#     "hooks": {
#       "UserPromptSubmit": [
#         {
#           "matcher": "",
#           "hooks": [
#             {
#               "type": "command",
#               "command": "/path/to/Token-maximizer/hooks/claude-code-hook.sh"
#             }
#           ]
#         }
#       ]
#     }
#   }

set -euo pipefail

INPUT=$(cat)
PROMPT=$(echo "$INPUT" | jq -r '.prompt // empty')

if [ -z "$PROMPT" ] || [ ${#PROMPT} -lt 20 ]; then
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RESULT=$(cd "$SCRIPT_DIR" && node dist/src/cli.js --json --no-translate "$PROMPT" 2>/dev/null) || exit 0

ORIGINAL_TOK=$(echo "$RESULT" | jq -r '.stages[0].tokenCounts["tiktoken/o200k_base"] // 0')
FINAL_TOK=$(echo "$RESULT" | jq -r '.stages[-1].tokenCounts["tiktoken/o200k_base"] // 0')
SAVINGS=$(echo "$RESULT" | jq -r '.totalSavings["tiktoken/o200k_base"] // 0')
OPTIMIZED=$(echo "$RESULT" | jq -r '.final // empty')

if [ "$SAVINGS" -le 5 ] 2>/dev/null; then
  exit 0
fi

cat <<EOF
{
  "hookSpecificOutput": {
    "hookEventName": "UserPromptSubmit",
    "additionalContext": "[TokenMaximizer] This prompt could save ${SAVINGS}% tokens (${ORIGINAL_TOK} → ${FINAL_TOK}). Optimized version:\n${OPTIMIZED}"
  }
}
EOF
