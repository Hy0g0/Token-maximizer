#!/usr/bin/env bash
#
# Pipe any prompt through tshrink before sending it to an LLM CLI.
#
# Usage:
#   tshrink-pipe "your prompt here" | claude -p
#   tshrink-pipe "your prompt here" | ollama run qwen2.5
#   echo "your prompt" | tshrink-pipe | claude -p
#
# Add to your shell profile for convenience:
#   alias tp='tshrink-pipe'
#   alias cc='tshrink-pipe "$(cat)" | claude -p'

set -euo pipefail

if [ $# -gt 0 ]; then
  tshrink "$@"
else
  tshrink
fi
