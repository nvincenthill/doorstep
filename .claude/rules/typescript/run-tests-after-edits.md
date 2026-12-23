# Run Tests After Edits

After any logic change to TypeScript or TSX files, run the test suite. Do not consider a task complete until tests pass.

## Command
Use the project's test script (non-watch mode):
```bash
pnpm test           # or: pnpm test:ci, pnpm exec vitest run
```
If no test runner is set up yet, add Vitest (`pnpm add -D vitest`) rather than skipping tests.

## Acceptance criteria
- All tests pass (exit code 0)
- No regressions in existing tests

## If tests fail
- **Refactor**: if the intended behavior did not change, fix the implementation until existing tests pass
- **Update tests**: if the intended behavior genuinely changed, update the affected tests and/or add new ones to cover the new behavior

Do not delete tests to make them pass. Do not add `.skip` or `.only` and leave it committed.

## When to add new tests
- Every new function, hook, or component with non-trivial logic needs a test
- Write the test alongside the implementation, not after
- Cover at minimum: the happy path, one error/empty state, and one boundary condition
