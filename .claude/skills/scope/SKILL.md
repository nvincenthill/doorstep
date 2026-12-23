---
name: scope
description: Turn a build prompt into clear requirements, explicit assumptions, and a thin-slice plan written to docs/plan.md. Fast (~5 minutes). Only writes .md files.
argument-hint: [problem statement]
---

Scope this problem: $ARGUMENTS

**HARD RULE: This command only reads code and writes `.md` files in `docs/`. Never create or edit source code.**

## Step 1 — Understand
Parse the prompt into:
- **Goal** — what the user/interviewer actually needs, in one sentence
- **Inputs / outputs** — data in, data out, interfaces (CLI, API, UI, library)
- **Constraints** — language, time, dependencies, anything stated or implied
- **Success** — how we will know it works (concrete, testable)

## Step 2 — Look at what exists
Quickly inspect the repo (file tree, `package.json` / `pyproject.toml`, existing code, any provided data or starter files). Note the stack and tooling already in place. Do not plan from assumptions when the answer is in the repo.

## Step 3 — Surface questions
List, as a short numbered list:
- **Questions** that would change the design (max 3, most important first)
- **Assumptions** you will make if not told otherwise

Present these to the user and wait. If the user says "proceed", continue with the assumptions as stated.

## Step 4 — Write `docs/plan.md`
Create or overwrite `docs/plan.md`:

```markdown
# <Project name>

## Goal
One sentence.

## Requirements
- Must-have, testable requirements

## Non-Goals
- Explicitly out of scope for this session

## Assumptions
- Each assumption made, so it can be revisited

## Design
Short: modules/files, data flow, key types or interfaces, and why this shape.

## Slices
Each slice is end-to-end, demoable, and verifiable. Slice 1 is the thinnest thing that works.

- [ ] Slice 1: <thin end-to-end path> — done when: <verification>
- [ ] Slice 2: <next most valuable increment> — done when: <verification>
- [ ] Slice 3: ...

## Stretch
- Nice-to-haves if time remains

## Open Questions
- Anything still unresolved
```

Also create `docs/log.md` if missing, with a heading `# Decision Log` and a first entry: `- <time> — Scoped: <one-line summary of the approach and why>`.

## Rules
- Keep slices small: each should take ~10–20 minutes
- Prefer the simplest design that meets the requirements
- Do not add scope the prompt did not ask for — put it in Stretch
