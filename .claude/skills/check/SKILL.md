---
name: check
description: Self-review the current uncommitted diff (or the last commit) for correctness bugs, edge cases, rule violations, and missing tests. Reports findings; fixes only when asked.
argument-hint: [optional: "fix", or a file/commit to review]
---

Review: $ARGUMENTS

## What to review
- Default: `git diff HEAD` (all uncommitted changes). If clean, review the last commit (`git show HEAD`).
- If a file or commit is named in the arguments, review that instead.
- Read `docs/plan.md` to know what the code is supposed to do.

## Checklist
1. **Correctness** — does it do what the plan says? Trace the main path with a concrete input.
2. **Edge cases** — empty input, null/None, zero, negative numbers, duplicates, very large input, unicode, malformed data, timezones, money/rounding (use integer cents or Decimal for currency).
3. **Error handling** — failures at boundaries (I/O, network, parsing) handled with clear errors; nothing swallowed silently.
4. **Rule violations** — check against `.claude/rules/zero-tolerance-rule-violations.md` and the language rule files.
5. **Tests** — is every non-trivial function tested? Is the unhappy path covered? Do the tests actually assert behavior?
6. **Verification** — run typecheck/lint/tests now and report results.
7. **Simplicity** — anything over-engineered, duplicated, or dead?

## Output
```
## Check — <scope reviewed>

Verification: typecheck ✅/❌ · lint ✅/❌ · tests ✅/❌ (N passed)

### Findings (most severe first)
1. [Bug / Edge case / Rule / Test gap / Simplify] file:line — problem → suggested fix

### Verdict
Ready to commit / fix N issues first
```

If there are no findings, say so in one line. If the arguments include "fix", apply the fixes, re-verify, and log notable fixes in `docs/log.md`.
