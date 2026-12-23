#!/usr/bin/env bash
# PostToolUse hook: lint/typecheck the file Claude just edited.
# Exit 2 sends stderr back to Claude so it fixes the errors before moving on.
# Tools that aren't installed yet are skipped silently, so this never blocks setup.

set -uo pipefail

file_path=$(jq -r '.tool_input.file_path // empty')
[[ -z "$file_path" || ! -f "$file_path" ]] && exit 0

find_up() {
  local dir
  dir=$(dirname "$file_path")
  while [[ "$dir" != "/" ]]; do
    [[ -e "$dir/$1" ]] && { echo "$dir"; return 0; }
    dir=$(dirname "$dir")
  done
  return 1
}

report_failure() {
  echo "$1 failed for $file_path:" >&2
  echo "$2" | tail -n 40 >&2
  exit 2
}

case "$file_path" in
  *.ts|*.tsx|*.mts|*.cts)
    project_dir=$(find_up package.json) || exit 0
    bin="$project_dir/node_modules/.bin"
    if [[ -x "$bin/eslint" ]]; then
      output=$(cd "$project_dir" && "$bin/eslint" --max-warnings=0 "$file_path" 2>&1) || report_failure "eslint" "$output"
    fi
    if [[ -x "$bin/tsc" && -f "$project_dir/tsconfig.json" ]]; then
      output=$(cd "$project_dir" && "$bin/tsc" --noEmit -p . 2>&1) || report_failure "tsc --noEmit" "$output"
    fi
    ;;
  *.py)
    if command -v ruff >/dev/null 2>&1; then
      ruff_cmd=(ruff)
    elif command -v uvx >/dev/null 2>&1; then
      ruff_cmd=(uvx ruff)
    else
      exit 0
    fi
    output=$("${ruff_cmd[@]}" check "$file_path" 2>&1) || report_failure "ruff check" "$output"
    "${ruff_cmd[@]}" format --quiet "$file_path" >/dev/null 2>&1
    ;;
esac

exit 0
