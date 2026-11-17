# Codex memory index — Skriptey/Userscripts-dev

Durable technical notes live in **`.claude/memory/`** and are shared by every AI
tool working on this repo. Start at the index:

- [`../.claude/memory/MEMORY.md`](../.claude/memory/MEMORY.md)

Add new durable facts there (one `<slug>.md` file + a one-line pointer in that
index), not here, so Claude Code and Codex always see the same memory. Record
anything that is genuinely Codex-specific (e.g. how a Codex review was run, and
its result) below.

## Codex-specific notes

- _No Codex review has run yet._ It is **owed** for PR #113, the Deezer 1.1.0 PR #119 and the parked
  `script/tidal/lyrics` branch — see `../.claude/HANDOFF.md` §1b. Review the token-capture commit on the
  Tidal branch (`document-start` fetch/XHR wrappers) and `deezer.user.js` gw-light field filtering first.
