# Handoff — Skriptey/Userscripts-dev

**Living operational document.** Update it at the end of every unit of work so any session
(or any person) can resume instantly. It records _where we are_, not _how we got here_.

Companion documents: [`CLAUDE.md`](CLAUDE.md) (binding house rules) and
[`memory/MEMORY.md`](memory/MEMORY.md) (durable technical facts).

**Last updated: 2026-12-14.** `main` was at `ddd68cb` (PR #119 merged) when this was written.

---

## 0. Starting a fresh session? Read this first

1. Read, in order: this file → [`CLAUDE.md`](CLAUDE.md) (house rules) →
   [`memory/MEMORY.md`](memory/MEMORY.md). Codex/other AI tools: start at
   [`../.OpenAI/AGENTS.md`](../.OpenAI/AGENTS.md).
2. `git fetch origin --prune && git checkout main && git pull`. Start new work on a fresh branch cut
   from `main`. (Cloud sessions may be told to use one named branch — use that.)
3. `npm install && npm run check` — lint, formatting, metadata check and the 26 offline tests should
   all pass. One old lint warning (unused `clientToken`, `spotify-enhancer.user.js:90`) is expected.
4. Pick up the **Queue** in §1, top first. Do not answer the owner's open questions (§5) for them.

Suggested opening prompt for the new session:
_"Read `.claude/HANDOFF.md`, `.claude/CLAUDE.md` and `.claude/memory/MEMORY.md`, then carry on with
the queue in HANDOFF §1."_

**Plain-English rule:** the owner wants everyday English in chat replies, issues and PRs — no jargon.

---

## 1. Right now

|                 |                                                                                                                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`main`**      | Everything below is merged and live on the public site.                                                                                                                                            |
| **Open PRs**    | None (check; the docs PR carrying this handoff may be open — see §2).                                                                                                                              |
| **Branches**    | `main`, `alpha`, `beta`, `release-candidate` (all level with `main`), `script/tidal/lyrics` (parked, unmerged), and a stray `docs/post-merge-branch-cleanup` (safe to delete).                     |
| **Model rules** | Analysis/planning on **Opus** (one agent after another); building on **Sonnet** or **Haiku**; Opus for building only when genuinely complex. **Never use Fable unless the owner explicitly asks.** |

**Done and merged**

- [x] 2026-12-14 security/updates setup (this PR): `dependabot.yml` now has weekly npm + CI-action updates
      for `main`, `alpha`, `beta`, `release-candidate` (7-day wait, no major bumps, grouped);
      `dependabot-auto-merge.yml` merges green npm update PRs; `dependabot-security-backport.yml` copies
      security fixes from `main` to the other three; npm audit / gitleaks / validate / CodeQL triggers
      cover all four branches. Dependabot PR #123 (cross-spawn security fix) merged; #122 and #124 were
      asked to rebase and need merging once green. **Owner must do the manual GitHub switches** in
      [`docs/SECURITY-SETUP.md`](../docs/SECURITY-SETUP.md) (Dependabot alerts/security updates, Actions
      PR permission, public-repo scanning). Open decision: mirror alpha/beta/rc to the public repo?
- [x] PR #113 (merge `2c698fe`): branch consolidation, the 3 Dependabot alerts (brace-expansion) plus a
      minimatch warning fixed (`npm audit` 0), new `dependency-audit.yml` (manifest changes + Mondays),
      GTIN clean-up across six scripts (#101), publish guard (#103), actionlint CI (#94), docs (#104).
      CodeQL (runs on the public copy) and Dependabot (weekly) were already configured.
- [x] PR #115: handoff/branch-topology docs. PRs #93, #110, #112 closed as superseded. The old branches
      are deleted. `alpha`, `beta`, new `release-candidate` are plain copies of `main`.
- [x] PR #119 (merge `ddd68cb`): **Deezer 1.1.0** — lyrics download (word-by-word / line / static; **off
      by default**), logged-out lyrics as its own **off-by-default** toggle with a visible "unofficial"
      warning, opt-in "gw-light" layer (quality badges, fuller credits; off by default), the real
      MusicBrainz timeout. 26 offline tests in `tools/test-lyrics.mjs`, now also run in CI
      (`validate.yml`).
- [x] Issues closed: #94, #101, #102, #103, #104; #51 (Pandora) closed as not planned.

**Parked: Tidal 1.1.0 (#117)** — finished, reviewed, **not merged**, by the owner's choice. It lives on
`script/tidal/lyrics` (11 commits on top of the Deezer work; line-synced lyrics; token capture from the
player's own requests at `@run-at document-start` with `unsafeWindow`, installed only when Download
Lyrics is on; an Opus security review whose fixes are included; 52 tests). To ship it: test in a
browser first, merge `main` into that branch (it is behind by the later docs/CI commits and its test
file and docs overlap with Deezer's), then PR to `main`.

**Not built:** inline Deezer title badges (plan Q7).

---

## 1b. Queue (in order)

1. [ ] **Owner: browser-test Deezer 1.1.0** (checklist is in PR #119's description: lyrics ZIP with
       word stamps, no 403/429 on a 30+ track album, logged-out toggle and warning, gw-light on/off
       and no leaks to other hosts). Then close #116 and #118. Fix anything found.
2. [ ] **Codex review is owed** for: the merged #113 work, Deezer (#119) and the parked Tidal branch.
       It cannot run from a cloud session (no Codex, no `dev-team` plugin there) — run it from the
       owner's machine; fix, re-run until clean; record the result in `.OpenAI/MEMORY.md` and here.
3. [ ] **Owner: browser-test Tidal** (Chrome and Firefox, Tampermonkey and Violentmonkey; token capture
       is the risky part; details and the review findings in `.claude/memory/deezer-tidal-lyrics.md`). Then land `script/tidal/lyrics` (#117) as above.
4. [ ] **#114 — MWBM intAppsAPI update checker.** Owner decided: a **keyless public update endpoint**
       (needs a change in `MWBMPartners/MWBM-intAppsAPI`) and **one shared "Userscripts" app** with a
       channel per script. Open decision: how `alpha`/`beta`/`release-candidate`/`main` map to channels.
       Next step: an issue (or PR) in the API repo for the endpoint — ask the owner first. Scripts then
       add an update check with its own menu toggle and a 24h throttle. Update-check only, no analytics.
5. [ ] **#44 epic, remaining:** the same lyrics approach for other services only if wanted; decide on
       #49 Amazon Music and #53 YouTube Music (kept open as "for consideration"; Pandora is closed).
6. [ ] **Ranked cleanup work (§7)** — top items: the same dead-timeout bug in the Qobuz, Spotify,
       Discogs and ITAM scripts, BunkrDL menu toggles, a CI check that the six `normaliseGtin` copies stay identical.
7. [ ] Bring `alpha`/`beta`/`release-candidate` forward to `main` after every merge
       (`git push origin origin/main:refs/heads/alpha origin/main:refs/heads/beta origin/main:refs/heads/release-candidate`
       — a plain fast-forward; nothing builds from them).

**GitHub state:** open issues #44, #49, #53 (for consideration), #114, #116, #117, #118.

**Not possible from a cloud session (do by hand):** deleting remote branches (blocked by the sandbox — use
the GitHub branches page), pushing to the GitHub **wiki** repo, and creating **milestones / Projects**
(no tool). See §3.

---

## 2. This session's last step

The docs/handoff/memory refresh of 2026-11-17 goes in via a small docs PR from the working branch. If it
is still open, merge it (docs only; only the secret scan needs to pass) so `main` carries this file.

---

## 3. Wiki, milestones and project board

- **Wiki.** `docs/wiki/` is the source of truth and is updated in the repo (Deezer page, FAQ, Home done in
  PR #119; Tidal page describes 1.0.2 until `script/tidal/lyrics` ships). Publishing to the real GitHub
  wiki is a manual maintainer step (separate `…wiki.git` repo; commands in `docs/README.md`).
- **Milestones / Projects.** None exist or could be created from the cloud session. Suggested setup, if the
  owner wants it: milestone **"Lyrics & ports"** (#44, #116, #117, #118, #49, #53), milestone **"Update
  checker"** (#114), and a Project board with columns Browser-testing / Codex-review / Blocked on owner / Ideas.
- Issues carry the state: #116/#118 "built, merged, awaiting browser test"; #117 "built, parked"; #114
  "decisions recorded, needs API change".

---

## 4. Branch topology

| Branch                               | Meaning                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `main`                               | Default branch. Pushes publish the public copy (`publish.yml`) and the index (`pages.yml`). |
| `alpha`, `beta`, `release-candidate` | Copies of `main`; nothing builds from them. Move forward by hand.                           |
| `script/tidal/lyrics`                | Parked Tidal 1.1.0 work (see §1).                                                           |
| `docs/post-merge-branch-cleanup`     | Stray; delete it.                                                                           |

Lesson kept from PR #93: never base a PR on a stale branch — a base that predates `.gitleaks.toml` makes
gitleaks fail on a public token. Details in `memory/branch-topology.md`.

---

## 5. Open decisions — need the repo owner

1. **Declare the plugin marketplace?** `.claude/settings.json` enables `dev-team@dev-team`, but with no
   `extraKnownMarketplaces` entry it is inert on a fresh clone. Adding one makes that repo's code load for
   everyone who trusts this folder, and its source could not be verified. Needs the owner to confirm the repo.
2. **Branch naming vs single branch.** `CLAUDE.md` says script work goes on `script/<slug>` branches, but a
   newer rule says one working branch and a single PR. In practice the owner has asked for one PR to `main`
   per batch. Confirm which rule should win going forward.
3. **Codex auto-load.** Codex reads a top-level `AGENTS.md`, not one inside `.OpenAI/`. Want a tiny
   top-level `AGENTS.md` pointing there (it would also need stripping from the public copy)?
4. **Device-wide rule.** Paste [`global-rules.md`](global-rules.md) into `~/.claude/CLAUDE.md` and
   `~/.codex/AGENTS.md` on each device (cannot be done from the cloud).
5. **Weak ports:** keep #49 Amazon Music and #53 YouTube Music open, or close them?

---

## 6. Environment notes

- **`dev-team-plugin` is not reachable from a cloud session** scoped to `skriptey` (cross-owner `add_repo` is
  refused). `.claude/settings.json` only records the intent.
- The MWBM intAppsAPI repo (`MWBMPartners/MWBM-intAppsAPI`) **can** be attached read-only with `add_repo`;
  its OpenAPI file is `web/docs/openapi.json`, update endpoints `GET /v1/updates/{app_slug}/{channel}?version=`.
- Deezer and Tidal hosts are unreachable from the cloud sandbox, so scripts for them can only be checked offline.
- **No API in this repo** — static userscripts plus a generated static index; OpenAPI/Swagger does not apply.
- `npm run check` = lint + `prettier --check` + metadata validation + offline tests (`npm test`). Run it
  before proposing a script change; `npm install` first.
- Remote branch deletion and tag pushes are blocked by the sandbox proxy (HTTP 403); branch creation and
  fast-forward pushes work. External fetches must send a real browser User-Agent (house rule).

---

## 7. Verified findings not yet actioned

1. **Dead `ontimeout` handlers** remain in Qobuz, Spotify, Discogs and ITAM (`GM_xmlhttpRequest` with an
   `ontimeout` but no `timeout:`, so a stalled request hangs "Looking up…" forever). Fixed in Deezer;
   fixed for Tidal on its parked branch. Use the `gmRequest` helper in `deezer.user.js`.
2. **BunkrDL's four injected UIs have no menu toggles** (`setupBunkrAlbum`, `setupBalbumsCards`,
   `setupAlbumItemButtons`, `setupBunkrFile`) — against the house rule.
3. **No CI guard on sibling drift:** `normaliseGtin` is byte-identical across six scripts with nothing keeping it so.
4. **No alpha install channel:** every `@downloadURL` points at production Pages and only pushes to `main`
   publish, so testers cannot receive alpha builds.
5. Tidy the unused `clientToken` in `spotify-enhancer.user.js:90` next time that script is touched
   (needs an `@version` bump).
6. The JSZip `@require` in BunkrDL and MetaIncDL is version-pinned but has no SRI hash; `validate-metadata`
   checks only that keys exist; nothing fails a PR that edits a script without bumping `@version`;
   `mb-iswc-seeder` is the only script without the live-updating menu pattern; `ITAMenhancer.user.js` has a
   raw NUL byte at line 2716 (write it as `'\u0000'`).
7. Possible bug to check against a real file: ITAM's word-by-word `.lrc` may glue Apple's words together
   (its TTML parser keeps only text inside word spans). Deezer's writer adds spaces explicitly.
