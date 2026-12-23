# Check Existing Utilities Before Creating New Ones

Before writing a new helper function or utility, search the codebase for an existing implementation.

## Before implementing any utility

1. Look in the project's shared code locations first (commonly `lib/`, `src/lib/`, `utils/`, `shared/`, `hooks/`, `types.ts`).
2. Use Grep to search for similar logic by keyword before writing new code.
3. If a utility exists: import and use it. Do not duplicate it.
4. If a new utility is needed:
   - Add it to the most appropriate existing shared file
   - If no file fits, create a new file with a clear, specific name (e.g. `format-date.ts`, not `helpers.ts` or `utils.ts`)
   - Export it explicitly

## Forbidden
```ts
// Inside a component file
function formatRelativeTime(date: string) { ... }  // should be in a shared module
const apiBase = process.env.API_URL                // should go through the existing API client
```

## Required
```ts
import { formatRelativeTime } from '@/lib/format-date'
import { apiFetch } from '@/lib/api'
```

Keeping utilities in a shared module makes them testable, discoverable, and reusable without scattering logic across files.
