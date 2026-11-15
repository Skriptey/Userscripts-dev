# Handoff — Skriptey/Userscripts-dev

**Living operational document.** Update it at the end of every unit of work so any session
(or any person) can resume instantly. Newest state at the top of each section; do not turn
it into a narrative history — it records _where we are_, not _how we got here_.

Companion documents: [`CLAUDE.md`](CLAUDE.md) (binding house rules) and
[`memory/MEMORY.md`](memory/MEMORY.md) (durable technical facts).

---

## 0. Starting a fresh session? Read this first

1. Read, in order: this file → [`CLAUDE.md`](CLAUDE.md) (house rules — the "Working
   method" section at the end was added 2026-09-23) → [`memory/MEMORY.md`](memory/MEMORY.md).
   Codex/other AI tools: start at [`../.OpenAI/AGENTS.md`](../.OpenAI/AGENTS.md).
2. `git fetch origin --prune && git checkout main && git pull` (the old working branch is gone;
   start new work on a fresh branch cut from `main`)
3. `npm install && npm run check` — should pass clean.
4. Pick up the **Queue** in §1, top first. Answer nothing on the owner's behalf — the
   open questions in §5 wait for them.

Suggested opening prompt for the new session:
_"Read `.claude/HANDOFF.md`, `.claude/CLAUDE.md` and `.claude/memory/MEMORY.md`, then
carry on with the queue in HANDOFF §1."_

---

## 1. Right now

|                    |                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| **Last updated**   | 2026-11-15                                                                                          |
| **Working branch** | None open. New work: cut a fresh branch from `main`.                                                |
| **Main**           | Contains everything below, merged by PR #113 (merge `2c698fe`). All checks passed after the merge.  |
| **Scheduled next** | Nothing scheduled. The Codex review is **still owed** (see the queue) — it could not run from here. |

**Done (all merged to `main` in PR #113)**

- [x] The three loose branches were merged or confirmed already covered (checked by comparing files,
      not commit titles), then deleted. PRs #93, #110 and #112 were closed as superseded.
- [x] Closed a hole that could have published a non-`main` branch to the public repo (#103)
- [x] Barcode (GTIN) clean-up across all six scripts that link to Harmony/MusicBrainz (#101)
- [x] Removed broken links to a deleted example script (#104)
- [x] Actionlint CI added (#94); working-method rules, `.OpenAI/` folder and docs pass added (#102)
- [x] Security: the 3 open Dependabot alerts (brace-expansion) and a minimatch warning are fixed;
      `npm audit` reports 0 problems. New `dependency-audit.yml` re-checks on manifest changes and
      every Monday. CodeQL (runs on the public copy) and Dependabot (weekly) were already set up.
- [x] `alpha` and `beta` were brought level with `main`, and a new `release-candidate` branch was
      created from it (all three at `2c698fe` right after the merge).

**In progress: Deezer 1.1.0 (issues #116, #118) — PR #119 to `main`; Tidal parked (#117)**

- Deezer: lyrics download (word-by-word, line, static; off by default; logged-out lyrics is a separate
  off-by-default toggle with a warning), opt-in "gw-light" layer (quality badges, full credits), the
  MusicBrainz timeout fix. Checked offline only (`npm run check`, 26 tests). **Nothing has run against
  live Deezer — the owner must try it in a browser** (checklist in the PR).
- **Tidal 1.1.0 (#117) is finished but NOT merged**, by the owner's choice: it is on the branch
  `script/tidal/lyrics` (11 commits: line-synced lyrics, document-start token capture, an Opus
  security review whose fixes are included, 52 tests in total). It needs the owner's browser testing
  first (Chrome and Firefox; token capture is the risky part). Ship it with a later PR from that branch;
  it will need `main` merged in and the shared test file/docs reconciled.
- Inline Deezer title badges (plan Q7) were not built.

**Queue (in order)**

1. [ ] **Codex review** of the merged work, the Deezer PR (#119) and the parked Tidal branch; fix what it finds; repeat until
       clean. Codex and the `dev-team` plugin aren't reachable from a cloud session, so it has to
       run from the owner's machine. Record the result in `.OpenAI/MEMORY.md` and here.
2. [ ] **#114 — MWBM intAppsAPI update checker.** Blocked on the owner: how to handle a public API
       key in public scripts, and registering the apps on the API server. See the issue.
3. [ ] The ranked work in §7 (top items: timeouts that never fire, BunkrDL menu toggles, a check
       that the six copies of the barcode helper stay identical).
4. [ ] #44 (multi-service epic): lyrics for Tidal and Deezer, Deezer's second data layer, and the
       decision on Amazon/Pandora/YouTube Music (#49, #51, #53). Big pieces of work, not quick wins.

**GitHub state:** open issues #44, #49, #51, #53 (ports "for consideration") and #114. #94, #101,
#102, #103, #104 are closed. No open PRs.

## 2. Branch topology

Verified 2026-11-15 after PR #113 merged.

| Branch              | Meaning                                                                           |
| ------------------- | --------------------------------------------------------------------------------- |
| `main`              | Default branch. Publishes the public copy on every push.                          |
| `alpha`             | Level with `main` (it was 94 behind, 0 ahead, so it was simply moved forward).    |
| `beta`              | Same as `alpha`.                                                                  |
| `release-candidate` | New. A copy of `main` taken after PR #113, as the staging point before a release. |

Nothing builds from `alpha`, `beta` or `release-candidate` (`pages.yml` and `publish.yml` only run
for pushes to `main`), so they are labels, not live channels. When `main` moves on, move them
forward by hand (a plain fast-forward — no force needed while they have nothing of their own).

---

## 3. PR #93 — why CI was red (resolved 2026-11-15)

**Resolved:** PR #93 was closed as superseded; its content shipped in PR #113. Kept below as a record of
the cause, because the same trap can catch any PR based on an out-of-date branch.

PR #93 (`ci: lint workflow files with actionlint`, author Salem874, closes #94) targets **`alpha`**,
not `main`.

- `actionlint` — **passes** (twice: push + pull_request events).
- `gitleaks (CLI)` — **fails**, `leaks found: 1`.

**Root cause: the stale base branch, not the change itself.** The gitleaks job checks out
`refs/pull/93/merge`, which is `5f156fb` merged into `alpha`'s tip `4025e579`. That tree predates
`.gitleaks.toml`, which was added to `main` later in `9637d52` to allowlist Tidal's **public**
`X-Tidal-Token` client identifier (`CzET4vdadNUFQ5JU`, used in `scripts/tidal/`). Retarget the PR
onto an up-to-date base and the finding disappears.

The same job also logs `Resource not accessible by integration` on the SARIF upload — that is the
known GitHub Advanced Security limitation on private Free-plan repos, and it is **not** the cause of
the red check (the step is guarded by `if: always() && github.event.repository.private == false`).

---

## 4. The Harmony GTIN bug

**Symptom.** Discogs Enhancer's _Harmony ↗_ button lands on Harmony showing:
`GTIN '4 943674 060023' contains invalid non-numeric characters`.

**Root cause.** Discogs stores barcodes in human-formatted form. `discogs-enhancer.user.js` reads
`identifiers[].value` where `type === 'Barcode'` straight from the Discogs public API and passes it
through unchanged. All six Harmony-linking scripts share a byte-identical
`buildHarmonyUrl(url, gtin)` that does `p.set('gtin', gtin || '')` with **no normalisation**.

**Second consumer of the same value.** Every one of the six also feeds the raw barcode into a
MusicBrainz Lucene query for the MagicISRC flow —
`` `${MUSICBRAINZ_BASE}/release?query=barcode:${encodeURIComponent(upc)}&fmt=json` `` — which a spaced
barcode also breaks. Fixing only the Harmony path would leave that half broken.

**Affected scripts.** `discogs-enhancer`, `deezer`, `qobuz`, `spotify-enhancer`, `tidal`, `ITAMenhancer`.

---

## 5. Open decisions — need the repo owner

**Resolved on 2026-11-15 (items 1–4):** one PR went to `main` (#113); `alpha`/`beta` were moved level
with `main` and kept; PR #93 was closed as superseded. Item 5 is still open.

1. **Single working branch.** The requirement is one maintained branch outside `alpha`/`beta`/`main`.
   This session is required by its harness to push to `claude/branch-merge-gtin-fix-8m2zw2`, so any
   rename is a follow-up. Needs a name and a policy entry in `CLAUDE.md`.
2. **PR base.** The working branch is cut from `main`; targeting `alpha` (90 commits behind) makes the
   PR diff _main's 90 commits plus our work_. Either fast-forward `alpha` to `main` first, or accept
   the large diff. Owner's call.
3. **Disposition of `alpha` and `beta`.** Fast-forward, delete, or repurpose. Both are 0 ahead, so
   nothing is lost either way — but deleting a branch is the owner's decision, not the agent's.
   Analysis recommends **delete**: they are 2026-06-15 fossils from the split-repo migration, nothing
   references them, and their only observable effect so far has been to turn PR #93 red.
4. **Close PR #93 as superseded?** Its content now lives on the working branch (`8b139cd`) with three
   defects corrected. Retargeting it instead would create the stacked PR the house rules forbid.
5. **Declare the plugin marketplace?** `.claude/settings.json` enables `dev-team@dev-team`, but with no
   `extraKnownMarketplaces` entry it is inert on a fresh clone. Adding one makes that repo's code load
   for everyone who trusts this folder — a trust-boundary expansion, and the source could not be
   verified from this environment. Needs the owner to confirm the exact repo before it is committed.

6. **Branch naming vs single branch.** `CLAUDE.md` still says script work goes on
   `script/<slug>` branches, but the new rule puts everything on one working branch. I've
   written it so the single-branch rule wins while it's in force. Confirm, or say if
   you'd rather the single branch itself be named/used differently.
7. **Codex auto-load.** Codex automatically reads a file called `AGENTS.md` in the repo's
   top folder — not one inside `.OpenAI/`. Want a tiny top-level `AGENTS.md` that just
   says "read `.OpenAI/AGENTS.md`"? (It would also need removing from the public copy.)
8. **Device-wide rule.** The AI-tool fallback rule can't be written to your own machines
   from the cloud. Paste the block in [`global-rules.md`](global-rules.md) into
   `~/.claude/CLAUDE.md` (and `~/.codex/AGENTS.md`) on each device.

**Recommended branch name:** `dev` — outside the `script/…`, `chore/…`, `docs/…` prefix namespace, which
`CLAUDE.md` reserves for short-lived single-change branches. Feature branches cut from and PR into `dev`;
one PR promotes `dev` → `main`, and that merge is what triggers `publish.yml` and `pages.yml`. `dev` must
be re-synced from `main` after every promotion — staleness is exactly what broke PR #93.

---

## 6. Environment notes for a future session

- **`dev-team-plugin` is not reachable from a Claude Code remote session** scoped to `skriptey`.
  `add_repo` refuses cross-owner adds and an unauthenticated clone of
  `MWBMPartners/dev-team-plugin` prompts for credentials. The
  `chore/claude-config-recovery-2026-07-20` branch is exactly the config that enables it
  (`{"enabledPlugins": {"dev-team@dev-team": true}}`). Merging that branch records the intent; it does
  not make the plugin available in a remote session.
- **No API surface.** This repo has no server, no HTTP endpoint and no hosted application —
  `tools/build-index.mjs` generates a static `site/` that GitHub Pages serves. OpenAPI/Swagger has
  nothing to describe here.
- `npm run check` = lint + `prettier --check` + `tools/validate-metadata.mjs`. Run it before proposing
  any script change. `node_modules/` is not committed; `npm install` first.

---

## 7. Verified findings not yet actioned

Ranked proposals for the alpha cycle, each carrying file:line evidence and adversarially spot-checked.

1. ~~**Reset stale `alpha`/`beta` onto `main`; close PR #93 as superseded**~~ — **done 2026-11-15.**
   PR #93 can no longer be retargeted: merging `5f156fb` now conflicts add/add against `8b139cd`.
2. **Dead `ontimeout` handlers in all five ports.** Every `GM_xmlhttpRequest` has an `ontimeout:`
   handler but **no `timeout:` property**, so it can never fire — a stalled request hangs
   "Looking up…" forever. The only real `timeout:` in each port sits on `GM_notification`
   (a toast duration). ITAM has 6 further such sites.
3. **BunkrDL's four injected UIs have no menu toggles** — `setupBunkrAlbum`, `setupBalbumsCards`,
   `setupAlbumItemButtons`, `setupBunkrFile` all run unconditionally, against the house rule.
4. **No CI guard on sibling drift.** `normaliseGtin` is byte-identical across six scripts today with
   nothing keeping it so. A byte-identity assertion in CI is the no-build-step-compatible fix.
5. **No alpha install channel.** Every `@downloadURL` points at production Pages, and both
   `pages.yml` and `publish.yml` fire only on push to `main` — nothing built on `alpha` is ever
   hosted, so testers cannot receive alpha builds.

Also noted 2026-09-23: `npm run check` passes but prints one old warning — an unused
`clientToken` variable in `scripts/spotify-enhancer/spotify-enhancer.user.js:90`.
Harmless; tidy it next time that script is touched (needs a `@version` bump).

Also verified: the JSZip `@require` in BunkrDL and MetaIncDL is version-pinned but carries **no SRI
hash**; `validate-metadata` checks only key _presence_, not the values the house rules promise;
nothing fails a PR that changes a script without bumping `@version`; `FAQ.md` has sections for only
4 of 9 scripts; `mb-iswc-seeder` is the only script without the live-updating menu pattern; and
`ITAMenhancer.user.js` carries one raw NUL byte at line 2716 — a deliberate delimiter, better
written as the `'\u0000'` escape (it is why `grep` calls the file binary).

**OpenAPI/Swagger: not applicable.** Independently confirmed twice — this repo has zero runtime
dependencies, no server code, and the generated index contains no `<script>` tag. There is no API
surface to describe, so a spec or a bundled Swagger UI would document something that does not exist.
