---
name: split-repo-architecture
description: This is the PRIVATE dev repo (Userscripts-dev); a generated PUBLIC mirror (Userscripts) serves Pages+issues, auto-published as KodeerderMannetjie. Read before any repo/CI/Pages/publish work.
metadata:
  type: project
---

**Set up 2026-06-15.** The collection now lives in two repos to keep one org
member off the public record while keeping install URLs identical.

- **`Skriptey/Userscripts-dev` — PRIVATE.** This repo. All dev happens here.
- **`Skriptey/Userscripts` — PUBLIC.** A generated mirror: serves the install
  index (GitHub Pages, `https://skriptey.github.io/Userscripts/`) and hosts user
  issues. Humans never edit it directly.

**Publish pipeline:** [`.github/workflows/publish.yml`](../../.github/workflows/publish.yml)
runs on every push to `main` here, copies the tracked tree to the public repo,
and commits+pushes it **as KodeerderMannetjie** via an SSH deploy key (repo
secret `SITE_DEPLOY_KEY`; public half = write-enabled Deploy key on the public
repo). Mirror transforms: rewrite `.github/CODEOWNERS` to drop non-public
members; remove `publish.yml`, `dependabot.yml`, and all of `.claude/`; strip any
[[private-scripts]] folder. The deploy-key push triggers the public repo's
`pages.yml`, which rebuilds Pages.

**Accounts/identity:** public footprint = **KodeerderMannetjie** only. The other
member (**not named in the public mirror**) is hidden by the split. gh CLI: keep
both accounts logged in, `gh auth switch` toggles the active one; the migration
was done with KodeerderMannetjie active. Commit author identity is set per-repo.
Day-to-day dev can run as the other account here (private) because the automation
re-publishes the public side as KodeerderMannetjie regardless.

**Free-plan constraints that shaped this** (don't relearn the hard way):
private repos on a Free org **cannot have rulesets/branch protection**, and
**CodeQL code-scanning needs paid Advanced Security on private repos**. So branch
protection + CodeQL + secret-scan run on the **public** mirror (free there);
this private repo runs only the cheap `validate.yml` (lint) + `publish.yml`.

**Initial seed** had to be pushed by the user (the agent's bulk push to a new
remote is hard-blocked by Claude Code's exfiltration guard). Future publishes run
in GitHub Actions, so they don't hit that. See [[private-scripts]],
[[project-setup]], [[claude-in-repo-convention]].
