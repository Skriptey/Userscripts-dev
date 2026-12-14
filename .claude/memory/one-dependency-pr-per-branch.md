# Rule: one dependency-update PR per target branch

Owner rule (2026-12-14), repo and device-wide. All Dependabot/security updates for one branch go in a single PR (all ecosystems) to avoid merge races. Implemented with `multi-ecosystem-groups` in `.github/dependabot.yml` + 'Grouped security updates' setting. Text in `.claude/CLAUDE.md` and `.claude/global-rules.md`.
