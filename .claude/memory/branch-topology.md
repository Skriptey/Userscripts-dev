# Branch topology — main / alpha / beta / release-candidate, and the PR #93 stale-base gitleaks trap

Read before touching branch policy, retargeting a PR, or debugging a red
`gitleaks (CLI)` check on a PR whose base isn't `main`.

## Current state (2026-11-15)

Resolved by PR #113: `alpha` and `beta` were fast-forwarded to `main` (they had nothing of their
own), a new `release-candidate` branch was cut from `main`, and the loose branches
(`ci/actionlint-workflow-lint`, `chore/claude-config-recovery-2026-07-20`, the GTIN working branch and
a Dependabot branch) were merged or confirmed covered and then deleted. PR #93 was closed as
superseded. Nothing builds from `alpha`/`beta`/`release-candidate`; move them forward by hand
(fast-forward) after `main` changes. The text below is the **historical** analysis (2026-08-21) and
is kept because its lessons (never base a PR on a stale branch) still apply.

## State as observed 2026-08-21

- **`main`** — the only actively-developed, up-to-date branch. Tip `9fe93bb`.
- **`alpha`** and **`beta`** — both pinned at `4025e579` ("Delete
  scripts/example-hello-world directory", 2026-06-15, the day of the
  private/public repo split). Both are **90 commits behind `main`, 0 commits
  ahead** — i.e. stale fossils, not divergent work. Nothing in workflows, docs,
  CONTRIBUTING, wiki, or the public-mirror config references them by name (wiki
  mentions of "beta" describe _script maturity_ — e.g. Qobuz/Spotify drafts —
  never a git branch).
- Two other branches exist for unrelated tracked work:
  `ci/actionlint-workflow-lint` (one commit `5f156fb`, adds
  `.github/workflows/lint.yml`, cut from `alpha`) and
  `chore/claude-config-recovery-2026-07-20` (one commit `4339ec7`, adds
  `.claude/settings.json` enabling the `dev-team@dev-team` plugin, cut from a
  point 8 commits behind `main`). See their own PR/analysis history for details;
  this note only captures the _general lesson_, below.

## The stale-base gitleaks trap (root-caused, reproduced locally)

**Symptom:** PR #93 ("ci: lint workflow files with actionlint", head
`ci/actionlint-workflow-lint` @ `5f156fb`, base `alpha`) showed `actionlint`
green but **`gitleaks (CLI)` red**, `mergeable_state: "unstable"`.

**Root cause:** `secret-scan.yml`'s gitleaks job checks out
`refs/pull/93/merge` — i.e. `5f156fb` merged onto **`alpha`'s tree**, not
`main`'s — with `fetch-depth: 0`, so `gitleaks git` scans **every fetched ref**
(~65-70 commits, including `main`-only history). One of those commits
(`623058f`) contains Tidal's **public** app token `CzET4vdadNUFQ5JU`
(`scripts/tidal/tidal.user.js`) — a known false positive that `main` already
allowlists via `.gitleaks.toml` (added later, in `9637d52` "ci(gitleaks):
allowlist Tidal's public app token (not a secret)"). **`alpha`'s tree predates
that commit**, so `.gitleaks.toml` isn't present when gitleaks loads its
allowlist from the checked-out tree → the allowlisted token re-triggers →
`leaks found: 1` → exit 1 → red check.

**The fix requires zero code/workflow changes** — merging the identical commit
onto `main`'s tree (which has `.gitleaks.toml`) scans clean (`gitleaks git`
locally confirmed: same 70 commits, exit 0, "no leaks found"). **Retargeting the
PR's base to `main` is the fix**: `gh pr edit <N> --base main`.

**Generalise this:** _any_ PR based on `alpha` or `beta` (or any branch whose
tree predates a security-relevant config file added later to `main`) can
reproduce this exact failure class. It is not a property of the PR's own diff.

## Secondary, unrelated red herring on the same PR

`secret-scan.yml` also shows a SARIF-upload error ("Resource not accessible by
integration") — this is because GitHub Advanced Security is unavailable on this
**private, Free-plan** repo (see `split-repo-architecture.md`). It is **not**
the cause of the red check: that step is guarded by
`if: always() && github.event.repository.private == false`, so it cannot fail
the job on this private repo.

## Practical guidance for future sessions

1. **Never target a new PR at `alpha` or `beta`.** Both are dead weight —
   0 commits ahead of `main`, 90 behind. If a branch was cut from one of them
   (as `ci/actionlint-workflow-lint` was), retarget its PR to `main` before
   merge; the merge-base being an ancestor of `main` means this is a clean,
   conflict-free rebase-equivalent, not a real retarget conflict.
2. **If you see a `gitleaks` failure on a PR, check the PR's _base_ branch
   first** before assuming the diff introduced a real secret — a stale base
   missing `.gitleaks.toml` (or any allowlist/config file added to `main`
   after the base branch was cut) reproduces this exact class of false
   positive.
3. **Whether to delete `alpha`/`beta` outright, fast-forward them, or
   repurpose them as real pre-release channels is a standing open decision**
   for the repo owner (not unilaterally decided by an agent) — see the
   branch-policy analysis that produced this note for the full tradeoffs
   (recommendation: delete, since nothing references them and their only
   observed effect to date has been this failure mode). If a `dev`-style
   long-lived integration branch is ever adopted, keep it **synced from
   `main` after every promotion** so it can never predate a CI config file the
   same way `alpha` did.
4. **`publish.yml` (the public-mirror pipeline) and `pages.yml` both trigger
   only on pushes to `main`** — so nothing on `alpha`/`beta`/any other branch
   ever reaches the public repo or the install index by normal push. The one
   latent risk is `publish.yml`'s `workflow_dispatch` trigger, which has no
   ref guard — manually dispatching it from a non-`main` ref would mirror
   that ref's tree to the public repo. Not yet hardened; flag if ever adding
   more long-lived branches.
