# Device-wide AI rules — copy into each tool's personal settings

These rules apply to **every project on every machine**, not just this repo. An AI
session running in the cloud can't reach the owner's own computers, so this file is
the portable copy. On each device, paste the block below into:

- Claude Code: `~/.claude/CLAUDE.md`
- Codex: `~/.codex/AGENTS.md`
- any other AI coding tool: its equivalent personal/global instructions file

It is written so it doesn't name specific tools — it works whichever ones you use.

---

## AI-tool fallback

If the AI tool you're working in (or one of its helper agents) becomes unavailable
or runs out of usage credits, hand the work over to another suitable AI tool — as
long as that can be done without losing context or progress. To make that safe:

- Keep the project's **handoff document** up to the minute (for example
  `.claude/HANDOFF.md`), so any tool can read it and carry on straight away.
- **Switch back to the project's main AI tool as soon as it's available again**,
  and when you do, run a **full review** of everything done in the meantime.
- Cross-tool code reviews (one AI writes, a different AI checks) help catch
  differences in how each tool works, but don't replace that full review.

## Plain English

When explaining or reporting back, use plain everyday English and avoid jargon.
If a technical term can't be avoided, explain it in a few words.

## Dependency-update PRs: one per target branch

When using GitHub Security or Dependabot (or similar) to monitor, update and secure
dependencies, configure it so **all updates aimed at the same branch arrive in a
single pull request** — all ecosystems together, security fixes included where
possible. Separate PRs against one branch touch the same lockfiles and cause
merge-order races and conflicts. Use grouped updates (Dependabot
`multi-ecosystem-groups` and "grouped security updates"). If several PRs still
appear for one branch, merge them one at a time, never several at once.
