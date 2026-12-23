---
name: build
description: Implement the next unchecked slice in docs/plan.md (or the named slice), with tests, verify typecheck/lint/tests pass, check it off, log decisions, and commit. One slice per invocation.
argument-hint: [slice number or description, optional]
---

Build: $ARGUMENTS

## Workflow
1. Read `docs/plan.md`. Pick the slice named in the arguments, or the first unchecked slice.
2. Read the relevant rule files in `.claude/rules/` for the languages involved.
3. Read the existing source files this slice touches.
4. If something blocks the slice (ambiguity that changes the design), ask **one** focused question and wait. Otherwise proceed and record minor assumptions in `docs/plan.md`.
5. Implement the slice. Write tests alongside the code, not after.
6. Verify — all must pass before the slice is done:
   - TypeScript: typecheck, lint, tests (see `.claude/rules/typescript/compile-and-lint.md`, `run-tests-after-edits.md`)
   - Python: ruff check, ruff format, pytest (see `.claude/rules/python/check-and-test.md`)
   - Run the thing once for real (CLI invocation, curl, script) and confirm the output
7. Update `docs/plan.md`: check off the slice. If the plan changed, edit it to reflect reality.
8. Append to `docs/log.md` one line per meaningful decision or course correction: `- <time> — <decision> — <why>`.
9. If this is a git repo, commit with a clear message describing the slice.
10. Report back in 3–5 lines: what was built, how it was verified, what's next.

## One slice only
Stop after one slice so the user can review, redirect, or demo. Do not continue to the next slice unless asked.

## Code quality
- **Pure functions first** — isolate logic from I/O so it is easy to test
- **Single responsibility** — if describing a function needs "and", split it
- **Explicit names** — no `data`, `info`, `helper`, `util`, `manager`, no abbreviations
- **Flat over nested** — early returns and guard clauses, max ~2 levels of indentation
- **Small functions** — ~30 lines is a signal to split
- **No premature abstraction** — extract only when logic repeats
- **Types are precise** — no `any`, no `as` assertions in TypeScript; modern annotations in Python
- **Validate at boundaries** — user input, files, network; trust internal code
- No dead code, no commented-out code, no TODO comments (unfinished work goes in the plan)

## Tests
- Test behavior, not implementation
- Cover happy path, one error/empty case, and one boundary condition
- Mock only at external boundaries (network, DB, filesystem, clock)
- Never delete, skip, or weaken tests to make them pass
