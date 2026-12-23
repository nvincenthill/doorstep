# Zero Tolerance for Rule Violations

All rules in `.claude/rules/` are always in effect. There are no optional rules.

## Before any action

1. Read all relevant rule files in `.claude/rules/` before writing code
2. Check for already-running processes before starting new ones:
   ```bash
   ps aux | grep -E "(tsc|eslint|vitest|jest|pytest)" | grep -v grep
   ```
3. Follow established patterns and conventions in the existing code
4. Verify typecheck, lint, and tests pass after any edit

## Absolutely forbidden

### All languages
- Comments that narrate what the code does instead of explaining why (see `comment-style.md`)
- English text that does not follow ASD-STE100 Simplified Technical English (see `simplified-technical-english.md`)

### TypeScript
- Starting duplicate TypeScript/lint processes when one is already running
- Using `any` types (see `typescript/no-any.md`)
- Using `let` when `const` is possible (see `typescript/no-let.md`)
- Using `npm`, `yarn`, or `npx` instead of `pnpm` (see `typescript/package-manager.md`)
- Using `as` type assertions (see `typescript/no-as-assertions.md`)
- Nested ternaries (see `typescript/no-nested-ternary.md`)
- Mutating arrays with push/pop/splice (see `typescript/prefer-spread.md`)
- Using margin utilities for sibling spacing instead of flex gap (see `typescript/prefer-flex-gap.md`)
- Skipping typecheck/lint after edits (see `typescript/compile-and-lint.md`)
- Skipping tests after logic changes (see `typescript/run-tests-after-edits.md`)
- Duplicating utilities that already exist (see `typescript/check-existing-utilities.md`)
- PascalCase or snake_case filenames (see `typescript/file-naming.md`)
- Arrow function syntax for function props in type/interface definitions (see `typescript/function-prop-types.md`)

### Python
- `%`-formatting or `.format()` for string interpolation (see `python/use-fstrings.md`)
- Pre-3.9 type annotation imports from `typing` when built-ins exist (see `python/modern-style.md`)
- Skipping ruff/pytest after edits (see `python/check-and-test.md`)
