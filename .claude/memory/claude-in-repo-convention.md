---
name: claude-in-repo-convention
description: This repo stores Claude context + memory under .claude/ (committed) so it syncs across devices via git.
metadata:
  type: project
---

Per the owner's request, **all Claude-related documents for this repo live under
`.claude/` and are committed**, so they carry over to new development on other
devices when the repo is cloned (git is the sync mechanism — unlike the
machine-local memory dir under `~/.claude/projects/...`, which does not travel):

- `.claude/CLAUDE.md` — house rules / conventions / standing tasks (context).
- `.claude/memory/` — durable memory: `MEMORY.md` index + `<slug>.md` files.

`.claude/settings.local.json` and any `*.local.json` stay **git-ignored**
(machine-local).

This repo is **private** and `.claude/` (and `.OpenAI/`) are **stripped from the
public mirror** by `publish.yml`, so memory may hold internal project context —
but never commit secrets, tokens or keys here.

Also in `.claude/`: `HANDOFF.md` (live "where we are now" note — read first in a
new session) and `global-rules.md` (device-wide rules to paste into personal AI
tool settings). The Codex side lives in `.OpenAI/` and points back here.

Related: [[project-setup]].
