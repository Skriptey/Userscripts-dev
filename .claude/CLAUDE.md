# Skriptey/Userscripts — house rules for Claude

Repo-specific conventions. These apply on top of the user's global
`~/.claude/CLAUDE.md` (security review, git-safety, secret-handling rules etc.).

## What this repo is

A collection of **browser userscripts**, authored as **plain JavaScript with no
build step** (Option 1). The `scripts/<slug>/<slug>.user.js` file is exactly what
users install — never minify, bundle, or transpile the shipped scripts.

## ⭐ Architecture — this is the PRIVATE dev repo; a PUBLIC mirror serves users

**`Skriptey/Userscripts-dev` (this repo) is PRIVATE.** Day-to-day development
happens here. A separate **PUBLIC** repo, **`Skriptey/Userscripts`**, is a
**generated mirror** that serves the install index (GitHub Pages at
`https://skriptey.github.io/Userscripts/`) and hosts user issues. Humans never
edit the public repo directly.

- On every push to `main`, [`.github/workflows/publish.yml`](.github/workflows/publish.yml)
  copies this repo's tracked tree to the public repo, **authored as
  `KodeerderMannetjie`** and pushed with a **short-lived GitHub App token**
  (secrets `PUBLISHER_APP_ID` + `PUBLISHER_APP_PRIVATE_KEY`; the App has
  Contents:write on the public repo only). No long-lived credential is stored —
  the org disables deploy keys in favour of Apps. The public footprint never
  shows this repo's authors or history.
- The mirror differs from this repo: `.github/CODEOWNERS` is rewritten to drop
  non-public members; dev-only paths are removed (`publish.yml`,
  `dependabot.yml`, the **entire `.claude/` directory**); and any private script
  (below) is stripped.
- **Install URLs are unchanged** (`…/Userscripts/<slug>/<slug>.user.js`) — the
  public repo keeps the name `Userscripts`.
- Free-plan limits drove this split: **private repos can't have rulesets/branch
  protection**, and **CodeQL needs paid Advanced Security on private repos** — so
  heavy CI and branch protection live on the (free) public mirror, not here.

### Private (unlisted) scripts — `.privatescript`

A `scripts/<slug>/` folder containing an empty **`.privatescript`** marker is
excluded from the install index (`tools/build-index.mjs` skips it) **and**
stripped from the public mirror by `publish.yml` — so it ships nowhere public and
lives only in this private repo.

## Claude context & memory live in `.claude/` (portable across devices)

All Claude-related documents for this repo are kept under `.claude/` and
**committed**, so they travel with the repo when it's cloned on another device
(git is the sync mechanism — the machine-local memory dir under
`~/.claude/projects/...` does not travel):

- `.claude/CLAUDE.md` — this file: context, conventions, standing tasks.
- `.claude/memory/` — durable memory. **Read `.claude/memory/MEMORY.md` at the
  start of a session**, and record new durable facts as `.claude/memory/<slug>.md`
  with a one-line pointer added to `MEMORY.md`.

`.claude/settings.local.json` and any `*.local.json` stay git-ignored as
machine-local. This repo is **private** and `.claude/` is **not mirrored** to the
public repo (see Architecture above), so memory may hold internal project
context — but still **never commit real secrets** (tokens, keys, passwords) as a
matter of hygiene.

## Layout conventions

- One folder per script: `scripts/<slug>/<slug>.user.js` (folder name, slug, and
  filename all match; slug is lowercase-hyphenated).
- Each script folder has its own `README.md`.
- `tools/` holds Node ESM helpers (`build-index.mjs`, `validate-metadata.mjs`,
  `lib/meta.mjs`) — keep them **runtime dependency-free** (Node built-ins only).
- Dev tooling: **ESLint (flat config, `eslint.config.js`) + Prettier**
  (devDependencies). Run `npm run check` (lint + format-check + validate) and
  `npm run format`. Lint/format never touch shipped scripts — they ship verbatim.
- `site/` is **generated** by `tools/build-index.mjs` and git-ignored — never
  commit it; it is built and deployed to Pages by `.github/workflows/pages.yml`.

## Userscript metadata (CI-enforced)

Every script must declare: `@name @namespace @version @description @author
@license @match`/`@include @grant @downloadURL @updateURL`. `@license` is
`GPL-3.0-or-later`. `@downloadURL`/`@updateURL` point at
`https://skriptey.github.io/Userscripts/<slug>/<slug>.user.js`. Bump `@version`
on every change to an existing script. Run `npm run check` (lint + Prettier +
metadata) before proposing a script change.

## ⭐ Standing task — keep docs current after every change (incl. after push)

A change isn't done until the docs that describe it are updated. After
completing any unit of work — **including after the commit and push** — review
and update `README.md` and any other affected documentation (per-script
`scripts/<slug>/README.md`, `CONTRIBUTING.md`, `SECURITY.md`, this `CLAUDE.md`,
and `.claude/memory/`) so they reflect the new reality. If a change touched
structure, install URLs, conventions, the build/CI flow, or behaviour, the
matching docs update lands in the same session. Don't treat documentation as
out of scope or "later."

## ⭐ Standing task — annotate every userscript, and document it (README + wiki)

Every userscript in this repo must be **thoroughly commented/annotated** — not
just for users, but as a learning and maintenance aid. This is a hard
requirement for new scripts and for edits to existing ones.

- **Header block** after the metadata: a high-level summary of what the script
  does, how it works (the non-obvious mechanics — APIs, parsing, decryption,
  rate limiting), why notable permissions/`@require`/`@connect` are needed, and
  how it's configured.
- **Inline comments** explaining intent (the "why"), section banners for major
  parts, and JSDoc-style comments on functions. Favour clarity over brevity.
- **Keep the comments true when you edit.** Annotations that no longer match the
  code are worse than none — update them in the **same** change, every time, and
  bump `@version`.

Each script also ships **two layers of human docs, kept in step with the code**:

1. **`scripts/<slug>/README.md`** — install link, what it does, options/settings,
   security & permissions notes, troubleshooting. (Required for every script.)
2. **GitHub Wiki page(s)** — source lives in [`docs/wiki/`](../../docs/wiki/)
   (committed, portable; mirrored to the wiki — see `docs/README.md`). Add a
   `docs/wiki/<Script>.md` usage page, link it from `Home.md` and `_Sidebar.md`,
   and add script-specific entries to `FAQ.md`.

When code behaviour changes, the annotations, the per-script README, **and** the
wiki page all update in the same session (this composes with the "keep docs
current" task above).

## ⭐ Standing task — every feature must be user-toggleable from the manager menu

**Every distinct feature of a userscript must be independently enable/disable-able
by the user from their userscript manager's menu** (Tampermonkey / Violentmonkey
etc.) — via `GM_registerMenuCommand`, persisted with `GM_getValue`/`GM_setValue`.
This is a hard requirement for new scripts and a retrofit obligation when editing
existing ones.

- A "feature" is any optional behaviour or UI the script adds: each badge/indicator
  set, each injected button, each integration/lookup, each auto-action, each
  download option. If it does something the user might not want, it gets its own
  toggle.
- Defaults are sensible (usually on), but the user can always switch any single
  feature off **without disabling the whole script**.
- Reflect every toggle in the script's README and wiki page, and bump `@version`.
- Requires the relevant grants (`@grant GM_registerMenuCommand GM_getValue
GM_setValue`). Composes with the annotations + "keep docs current" tasks.

## ⭐ Standing task — use a real browser User-Agent for external content fetches

**Any time the build, a test, or an ad-hoc verification fetches external content**
— a third-party site's HTML/JS/API (e.g. scraping the Apple Music app bundle for
a token, hitting a provider API to confirm a field, downloading a remote asset) —
**send a current real-browser `User-Agent` header and follow redirects** (`curl
-fsSL -A "<Chrome/Safari/Firefox UA>" …`, or `-H "User-Agent: …"` for other
clients). Many sites **301-redirect or serve stripped/blocked responses** to
default `curl`/`node`/`python`/`wget` agents, which silently breaks or misleads
tests. Applies to throwaway research commands **and** any CI step that reaches a
third-party origin. (Not needed for GitHub's own API via `gh`, which authenticates
properly.)

**After any change that could introduce new ignorable artifacts, review and
update `.gitignore` in the same change — don't defer it.** Triggers include:
adding build/tooling output or caches, new dev dependencies or lockfiles, local
config or env/secret files, editor/IDE folders, OS cruft, or new generated
directories. If a change adds something that shouldn't be tracked, add the
pattern; if it removes the reason for an ignore, drop the stale pattern. Verify
with `git status --porcelain` (and `git check-ignore -v <path>` to confirm a
rule matches). Keep the file grouped and commented as it is now.

## Standing task — security review (userscript-specific)

In addition to the global pre-PR security review: because these scripts run in
end users' browsers, also check that a script does not inject unsafe HTML/JS
(no `innerHTML`/`insertAdjacentHTML` with untrusted page data without
sanitising), does not exfiltrate page data, requests the **minimum** `@grant`s,
and only uses `@require` with a **pinned, trusted, versioned** URL.

## ⭐ Standing task — branch naming: userscript work on `script/…` branches

Any work that changes a **specific userscript** goes on a branch named
**`script/<slug>`** — the script's `scripts/<slug>/` folder name, lower-cased
(e.g. `script/bunkrdl`). For a specific piece of functionality, add a trailing
`/<description>` (e.g. `script/bunkrdl/security-patch`,
`script/bunkrdl/per-item-buttons`). Work that doesn't target a userscript uses
another prefix instead (e.g. `chore/…`, `repo/…`, `docs/…`). Never commit
straight to `main` — branch, then PR (see the git-safety rules).

## ⭐ Standing task — track every change with a GitHub Issue + atomic commits

Every change is tracked by a **GitHub Issue** and lands as its own commit:

- **One issue per change.** Open a GitHub Issue describing the work, labelled
  with the **userscript it relates to** — the label name is the script's
  `scripts/<slug>/` folder name (e.g. `BunkrDL`). Create the label once if
  missing:
  `gh label create "<slug>" --color C8A4D0 --description "Relates to the <slug> userscript"`.
  A change that doesn't relate to a userscript uses another appropriate label
  (e.g. `documentation`, `enhancement`) or none.
- **Commit individually.** One logical change per commit — don't batch unrelated
  edits. Reference the issue in the commit (`… (#NN)` / `Refs #NN`); use
  `Closes #NN` on the commit or PR that completes it.
- **Update the issue thoroughly** — what changed and why, with the linked
  commits/PRs — and close it when the work lands.

## ⭐ Standing task — label PRs by the userscript(s) they change

A PR's labels must include **one label per userscript it changes** — a label
(the `scripts/<slug>/` folder name) for every `scripts/<slug>/…` file the PR
touches; multiple userscripts → multiple labels. Create any missing label first
(`gh label create …`). A PR that changes no userscript uses another appropriate
label (e.g. `documentation`, `tooling`) or none. Set labels at creation:
`gh pr create … --label "<slug>"` (repeat `--label` per userscript).

## ⭐ Standing task — one PR for related changes (no stacked-PR merge races)

When several changes touch the **same resource(s)** — the same `scripts/<slug>/` file,
or a tightly-coupled set (a feature **and** its companion script **and** their shared
docs) — land them in a **single PR**, not a chain of stacked/dependent PRs. Stacked PRs
that target one another race on merge order and **conflict on the shared file's
`@version` bump and overlapping hunks**.

- Prefer **one branch + one PR** that bundles the related work. Keep them as separate,
  **atomic commits** within that PR for readability (one logical change per commit still
  applies), and bump `@version` **once** to the final value.
- **Never open a PR whose base is another open feature branch** for changes to the same
  file — bundle into one PR instead.
- One PR may **close several issues** (`Closes #A, #B`) and carry **several labels** (one
  per userscript it touches) — these compose with the issue-tracking + PR-labelling tasks
  above.
- Split into **separate** PRs only when the changes touch **independent** resources that
  cannot conflict (different `scripts/<slug>/` folders with **no shared files**) and there
  is a reason to review/ship them separately.
- If a stack has already been pushed, **consolidate** before merge: retarget the topmost
  PR (which already contains every commit) to `main`, update its title/body to cover the
  whole bundle, and close the intermediate PRs as superseded.

## ⭐ Standing task — write Issue/PR bodies with real line breaks

Always pass multi-line GitHub Issue/PR bodies via **`--body-file <file>`** (write
the body with a heredoc), or otherwise ensure the string contains real newlines.
**Never** build a body with shell ANSI-C quoting (`$'…\n…'`): an embedded
apostrophe closes the `$'…'` early, so the remainder becomes an ordinary
single-quoted string and every `\n` after it renders **literally** in the issue
(this is what broke issue #9). `--body-file` avoids the quoting trap entirely;
after creating, spot-check that the rendered body has no literal `\n`.
