# Agent Instructions

Shared instructions for every AI coding tool used in this repo (Claude Code reads this via `CLAUDE.md`; Cursor reads it directly and via `.cursor/rules/`).

## Context
This is a time-boxed build session. Optimize for a **working, verified, explainable** result over a large one. Ship a thin end-to-end slice first, then iterate.

## Source of truth: markdown files in `docs/`
- `docs/plan.md` — requirements, assumptions, open questions, and the slice checklist. Read it before doing any work. Keep checkboxes current.
- `docs/log.md` — append-only decision log: one line per meaningful decision or course correction, with the reason.
- `docs/recap.md` — end-of-session summary for walking interviewers through the work.

Write plans, decisions, and summaries to these files — not only to chat — so any tool (Claude Code, Cursor) can pick up where the other left off.

## Rules
Code quality rules live in `.claude/rules/` and are always in effect:
- `.claude/rules/zero-tolerance-rule-violations.md` — index of forbidden patterns (read first)
- `.claude/rules/comment-style.md` — all languages
- `.claude/rules/simplified-technical-english.md` — all English prose (docs, comments, commits, responses)
- `.claude/rules/typescript/` — TypeScript rules, one file per rule
- `.claude/rules/python/` — Python rules, one file per rule

Read the relevant rule files before writing code in that language.

## Working style
- Read before writing: inspect existing code and `docs/plan.md` before changing anything
- Small, verified steps: after each change, run typecheck/lint/tests for that language and fix failures before moving on
- Never assume silently: if a requirement is ambiguous, ask **one** focused question, or record the assumption in `docs/plan.md`
- Keep it simple: no speculative abstractions, no features beyond the plan
- Validate at system boundaries only (user input, external APIs, files)
- Prefer editing existing files over creating new ones
- Commit after each verified slice with a clear message; never push without explicit instruction

## Workflow commands
Available as slash commands in both Claude Code (`.claude/skills/`) and Cursor (`.cursor/commands/`):
- `/scope [problem]` — turn the prompt into requirements + a thin-slice plan in `docs/plan.md`
- `/build [slice]` — implement the next unchecked slice (or the named one), verify, check it off, commit
- `/check` — self-review the current diff for bugs, edge cases, rule violations, and missing tests
- `/recap` — write `docs/recap.md` summarizing what was built, decisions, tradeoffs, and next steps

Longer-form, multi-plan workflow (plans live in `plans/<name>.md`, indexed by `plans/README.md`):
- `/plan [feature]` — read the codebase, surface questions, then write a detailed plan file
- `/review-plan [name]` — review a plan for clarity, completeness, and conflicts with the codebase
- `/todo [name]` — append a phased, atomic todo list to a plan
- `/implement [name]` — implement every task in a plan end-to-end (user-invoked only)
