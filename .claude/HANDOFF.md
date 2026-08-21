# Handoff — Skriptey/Userscripts-dev

**Living operational document.** Update it at the end of every unit of work so any session
(or any person) can resume instantly. Newest state at the top of each section; do not turn
it into a narrative history — it records _where we are_, not _how we got here_.

Companion documents: [`CLAUDE.md`](CLAUDE.md) (binding house rules) and
[`memory/MEMORY.md`](memory/MEMORY.md) (durable technical facts).

---

## 1. Right now

|                        |                                                                     |
| ---------------------- | ------------------------------------------------------------------- |
| **Working branch**     | `claude/branch-merge-gtin-fix-8m2zw2` (cut from `main` @ `9fe93bb`) |
| **Eventual PR target** | `alpha` — **see the open decision in §5**                           |
| **Last updated**       | 2026-08-21                                                          |

**In flight this session**

- [x] Branch analysis of `ci/actionlint-workflow-lint` and `chore/claude-config-recovery-2026-07-20`
- [x] Root-caused PR #93's red CI check — reproduced with gitleaks 8.30.1
- [x] Landed both branches' content onto the working branch (no stacked PRs)
- [x] Fixed a public-mirror security hole found while reviewing — closes #103
- [x] GTIN normalisation across all six Harmony-linking scripts — closes #101
- [x] Broken `example-hello-world` doc links removed — closes #104
- [x] Full GitHub issue sweep (42 issues, open + closed) verified against real code
- [x] Ranked new-work proposals for the alpha cycle — 16, evidence-backed
- [ ] Remaining documentation pass (CI list in CONTRIBUTING, FAQ coverage for 6 scripts)

**Commits on the working branch**

| Commit    | What                                                            |
| --------- | --------------------------------------------------------------- |
| `c41d814` | Adds this handoff document                                      |
| `8b139cd` | `lint.yml` — actionlint CI, with three corrections (closes #94) |
| `e4ec008` | `publish.yml` — guard the mirror to `main` only (closes #103)   |
| `6c4324d` | `.claude/settings.json` — tracked plugin enablement             |
| `1d99153` | HANDOFF progress update                                         |
| `1e350df` | Broken `example-hello-world` links removed (closes #104)        |
| `e596688` | GTIN normalisation across six scripts + docs (closes #101)      |

**Issues opened this session:** #101 (GTIN bug), #102 (branch/CI consolidation),
#103 (publish.yml hole), #104 (broken docs links).

**Issue sweep applied:** #13 closed completed, #16 closed not-planned, #44 body rewritten with a
code-verified progress checklist, annotations added to #18 / #24 / #67, #94 body corrected.
21 of 25 issues in #3–#43 and 15 of 17 in #44–#94 verified clean, no action needed.

---

## 2. Branch topology

Verified 2026-08-21 with `git fetch origin --prune`.

| Branch                                    | Tip                     | vs `main`              | Notes                                                      |
| ----------------------------------------- | ----------------------- | ---------------------- | ---------------------------------------------------------- |
| `main`                                    | `9fe93bb` (2026-08-21)  | —                      | Default branch. Publishes the public mirror on every push. |
| `alpha`                                   | `4025e579` (2026-06-15) | **90 behind, 0 ahead** | Stale, not divergent.                                      |
| `beta`                                    | `4025e579` (2026-06-15) | **90 behind, 0 ahead** | Stale, not divergent. Identical to `alpha`.                |
| `ci/actionlint-workflow-lint`             | `5f156fb` (2026-07-19)  | 1 ahead of `alpha`     | PR #93. Adds `.github/workflows/lint.yml` only.            |
| `chore/claude-config-recovery-2026-07-20` | `4339ec7` (2026-07-20)  | 1 ahead, 8 behind      | Adds `.claude/settings.json` only.                         |

Because `alpha` and `beta` are 0 commits _ahead_, nothing is lost by fast-forwarding either
to `main`. That is a decision for the repo owner — see §5.

---

## 3. PR #93 — why CI is red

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

1. **Reset stale `alpha`/`beta` onto `main`; close PR #93 as superseded** — XS effort, critical value.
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

Also verified: the JSZip `@require` in BunkrDL and MetaIncDL is version-pinned but carries **no SRI
hash**; `validate-metadata` checks only key _presence_, not the values the house rules promise;
nothing fails a PR that changes a script without bumping `@version`; `FAQ.md` has sections for only
4 of 9 scripts; `mb-iswc-seeder` is the only script without the live-updating menu pattern; and
`ITAMenhancer.user.js` carries one raw NUL byte at line 2716 — a deliberate delimiter, better
written as the `'\u0000'` escape (it is why `grep` calls the file binary).

**OpenAPI/Swagger: not applicable.** Independently confirmed twice — this repo has zero runtime
dependencies, no server code, and the generated index contains no `<script>` tag. There is no API
surface to describe, so a spec or a bundled Swagger UI would document something that does not exist.
