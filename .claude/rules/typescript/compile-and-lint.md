# Always Typecheck and Lint After Edits

After any TypeScript or TSX file change, run typecheck and lint before considering the task complete. Do not move to the next task until both pass clean.

## Commands
Run from the directory containing the relevant `package.json`. Use the project's scripts if they exist:
```bash
pnpm typecheck      # or: pnpm exec tsc --noEmit
pnpm lint           # or: pnpm exec eslint .
```

## Acceptance criteria
- Typecheck exits 0 with zero errors
- Lint exits 0 with zero errors or warnings

If either fails: fix the errors, do not skip or suppress them. Do not add `// @ts-ignore`, `// @ts-expect-error`, or `/* eslint-disable */` to silence errors — fix the underlying issue.

## Avoiding duplicate processes
Before starting a new typecheck or lint run, check whether one is already running:
```bash
ps aux | grep -E "(tsc|eslint)" | grep -v grep
```
If a watcher is already running, let it pick up the file change automatically rather than starting a second process.
