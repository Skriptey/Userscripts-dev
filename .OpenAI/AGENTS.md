# Codex / OpenAI context — Skriptey/Userscripts-dev

This folder is the OpenAI/Codex counterpart of `.claude/`. It deliberately **points
at** the Claude files instead of copying them, so there is one source of truth and
nothing drifts. Like `.claude/`, this folder is **private**: `publish.yml` strips it
from the public mirror.

## Read these, in this order, at the start of any session

1. [`../.claude/HANDOFF.md`](../.claude/HANDOFF.md) — where the work is **right
   now**: working branch, what's done, the queue, open questions for the owner.
2. [`../.claude/CLAUDE.md`](../.claude/CLAUDE.md) — the binding house rules and
   standing tasks. They apply to Codex exactly as they apply to Claude Code (read
   "Claude" as "whichever AI tool is working").
3. [`MEMORY.md`](MEMORY.md) — index of durable technical notes.

## Codex's usual role here

The owner's working method is **cross-AI review**: work built with Claude Code is
reviewed by Codex, and vice versa, repeating fix → re-review until the review finds
nothing. When reviewing, check the working branch named in `HANDOFF.md` §1 against
`main`, and hold it to the house rules (annotations, menu toggles, `@version` bumps,
docs kept in step, minimal `@grant`s, no unsafe HTML injection).

If Codex takes over because Claude Code is unavailable (see the AI-tool fallback
rule), follow the same "steps after every finished piece of work" in `CLAUDE.md`,
including keeping `HANDOFF.md` up to the minute.

## Quick facts

- Plain JavaScript userscripts, **no build step** — `scripts/<slug>/<slug>.user.js`
  ships exactly as written.
- Checks: `npm install` once, then `npm run check` (lint + format + metadata).
- No API, so no OpenAPI/Swagger docs apply.

## Dependency-update PRs

One PR per target branch for all dependency updates (all ecosystems, security fixes included) to avoid merge races. Full rule: `.claude/CLAUDE.md` ("one dependency-update PR per target branch") and `.claude/global-rules.md`.
