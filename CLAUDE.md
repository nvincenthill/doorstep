@AGENTS.md

## Claude Code specifics
- Slash commands are defined in `.claude/skills/<name>/SKILL.md`
- A PostToolUse hook (`.claude/hooks/check-file.sh`) lints/typechecks each edited file; when it reports errors, fix them before continuing
