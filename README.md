# Overture Build

A clean, pre-configured workspace for a time-boxed AI build session. Works with Claude Code and Cursor.

## Layout
| Path | Purpose |
|---|---|
| `AGENTS.md` | Shared instructions (source of truth for both tools) |
| `CLAUDE.md` | Claude Code entry point; imports `AGENTS.md` |
| `.claude/rules/` | Code quality rules — TypeScript, Python, comments |
| `.claude/skills/` | `/scope`, `/build`, `/check`, `/recap` |
| `.claude/hooks/check-file.sh` | Auto eslint + tsc / ruff on every file Claude edits |
| `.cursor/rules/` | Cursor rules that point at the same `.md` files |
| `.cursor/commands/` | Same four commands for Cursor |
| `assignment.md` | The take-home prompt: a web app on Overture Maps data |
| `docs/` | `plan.md`, `log.md`, `recap.md` — the handoff between tools |

## Session flow
1. `/scope <paste the prompt>` → answer questions → `docs/plan.md`
2. `/build` → one slice, verified, committed. Repeat.
3. `/check` before showing anything (`/check fix` to apply fixes)
4. `/recap` at the end → `docs/recap.md` talk track

## Rolling back
The clean setup is tagged `setup`.
```bash
git reset --hard setup && git clean -fdx   # wipe everything back to the clean setup (deletes untracked files!)
git checkout -b attempt-2 setup             # or: start a fresh attempt on a new branch, keeping the old one
git tag                                     # list setup tags
```
After changing the kit itself, commit and move the tag: `git tag -f setup`.

## Prereqs
- `pnpm`, `node`, `python3`
- `ruff` for Python checks (`brew install ruff` or `brew install uv` for `uvx ruff`); the hook skips Python checks if neither is installed
