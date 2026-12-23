---
name: recap
description: Write docs/recap.md — a concise walkthrough of what was built, how it works, key decisions and tradeoffs, how it was verified, and what comes next. For presenting work at the end of a session. Only writes .md files.
---

Write a recap of this session's work.

**HARD RULE: Only write `docs/recap.md`. Do not change source code.**

## Read first
- `docs/plan.md` and `docs/log.md`
- `git log --oneline` for the sequence of slices
- The main source and test files

## Write `docs/recap.md`

```markdown
# Recap — <Project name>

## What it does
2–3 sentences, plain language.

## How to run it
Exact commands to install, run, and test.

## How it works
Short walkthrough of the main modules and data flow. Point to files.

## Key decisions & tradeoffs
- Decision — why — what was traded off (pull from docs/log.md)

## How it was verified
Tests (count, what they cover), manual runs, edge cases checked.

## How AI was used
Where AI accelerated the work, where its output was corrected or rejected, and how it was kept on track (plan file, rules, verification loop).

## Known limitations
Honest list.

## Next steps
What I would do with another hour / another week, in priority order.
```

Keep it tight — this is a talk track, not documentation. Then print a 5-bullet verbal summary in chat.
