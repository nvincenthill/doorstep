# Package Manager — Use pnpm

This project uses `pnpm`. Do not use `npm`, `yarn`, or `npx` for package operations.

## Install / add dependencies
```bash
pnpm add <package>
pnpm add -D <package>
```

## Run scripts
```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm dev
pnpm build
```

## Install all dependencies
```bash
pnpm install   # install from lockfile — use this in CI and after pulling
```

## Forbidden
```bash
npm install <package>    ❌
npm run <script>         ❌
yarn add <package>       ❌
npx <tool>               ❌
```

The `pnpm-lock.yaml` is the source of truth for locked versions. Always commit lockfile changes.
