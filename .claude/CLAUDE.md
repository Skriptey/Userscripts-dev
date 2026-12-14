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
- `.claude/HANDOFF.md` — the live "where we are right now" document. **Read it
  first in any new session** (after this file) and keep it current as you go —
  see the handoff standing task below.
- `.claude/global-rules.md` — copy of the device-wide rules (AI-tool fallback
  etc.) the owner keeps in their personal `~/.claude/CLAUDE.md` /
  `~/.codex/AGENTS.md` on each machine.

The OpenAI/Codex equivalent lives in **`.OpenAI/`** (`AGENTS.md` context +
`MEMORY.md` index). It points back at the files above rather than copying them,
so there is one source of truth. Like `.claude/`, `.OpenAI/` is **stripped from
the public mirror** by `publish.yml`.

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

---

# Working method — owner-directed rules (added 2026-09-23)

The sections below set **how** work is done in this repo. They add to the standing
tasks above; where one seems to clash with an earlier rule, the note in that
section says which wins. Anything still unclear is listed in `HANDOFF.md` §5 as an
open decision for the owner.

## ⭐ Standing rule — plain English, no jargon

When reporting back or explaining anything to the owner — chat replies, handoff
notes, issue and PR text — **write in plain, everyday English**. Avoid technical
jargon, even though the owner is technical: say what happened and why it matters
in words anyone could follow. If a technical term can't be avoided (a file name, a
command), explain it in a few plain words the first time it appears. Short
sentences, concrete examples, no acronym soup.

## ⭐ Standing task — keep the handoff document current as you go

[`.claude/HANDOFF.md`](HANDOFF.md) is the single "where are we right now" record.
**Update it as you go — not just at the end** — so that if the session is cut off
at any moment (crash, restart, running out of usage, switching AI tool), a brand
new session with no chat history can read it and carry on. At minimum, after every
finished piece of work and before any planned pause or restart, it must show:

- the working branch and where it is in relation to `main` / `alpha`;
- what's done, what's in progress, and the **ordered queue** of what's next;
- open questions waiting on the owner;
- anything scheduled (e.g. a planned Codex review) and what it should check.

Keep it a snapshot of _now_, not a diary.

## ⭐ Standing rule — how work is planned, built and checked (GIRFT)

Aim: **Get It Right First Time**, while spending usage credits carefully.

- **Think hard first.** Do a proper analysis and plan before changing code.
  Workflows / multi-step agent runs may be used to plan and to do the work.
- **Analysis and planning:** use **Opus** agents, run **one after another
  (sequentially), not in parallel** — each builds on the last. (Owner's reasoning,
  as of 2026-09: the latest Opus is cheaper than, and at least as good as, the
  latest Fable for this.)
- **Building (implementation):** use **Sonnet** or **Haiku**, whichever fits —
  Haiku for mechanical edits, Sonnet for normal code. Use **Opus** only when the
  change itself is genuinely complex.
- **Plugins:** the `dev-team` plugin (see `.claude/settings.json`) may be used for
  any of the above, and to suggest fixes, tweaks, enhancements and new features.

## ⭐ Standing task — cross-AI code review until clean

All code goes through a review loop using a **different AI system from the one
that wrote it** — e.g. built with Claude Code → reviewed by **Codex**, and vice
versa (the `dev-team` plugin can drive this). Issues the review finds are fixed,
then the review runs **again**, repeating until it finds nothing. Record the
outcome (clean / what was fixed) in the issue and in `HANDOFF.md`. If the other
AI system isn't reachable from the current environment, say so plainly in the
handoff and mark the review as **still owed** — never quietly skip it.

## ⭐ Standing task — steps after every finished piece of work

After each piece of work is complete, in this order (bundle steps where sensible):

1. **Commit and push** it to the current **single working branch** (the one that
   will later be merged into `alpha` — see below), as its own atomic commit.
2. **Update its GitHub Issue(s)** — each task's issue individually (what changed,
   why, which commit).
3. **Update Claude memory and context** in `.claude/` (this file, `memory/`).
4. **Update OpenAI/Codex memory and context** in `.OpenAI/`.
5. **Update `HANDOFF.md`** so the next session can pick up instantly.

## ⭐ Standing rule — one working branch, no PR stacking (current cycle)

For the current cycle **all changes are committed to one working branch**, which
will later be merged into **`alpha`** through **a single PR created at the end**.
Do not open a PR per change, and never open PRs that build on each other. This
tightens the "one PR for related changes" task above.

- The current working branch is named in `HANDOFF.md` §1.
- While this rule is active it takes priority over the `script/<slug>` branch
  naming task above — individual script changes are separate **commits** (and
  issues) on the working branch, not separate branches. (Flagged to the owner as
  an open question in `HANDOFF.md` §5 in case both should apply.)

## ⭐ Standing task — thorough documentation, including API docs where relevant

When asked for a documentation pass, cover **every** `.md` file (root, `docs/`,
`docs/wiki/`, every `scripts/<slug>/README.md`), any in-script help text (menu
labels, tooltips, header comments), and everything in `.claude/` and `.OpenAI/`.

If the project offers an **API**, keep its **OpenAPI/Swagger** description current;
if it also has web-based parts and no Swagger UI, add a browsable Swagger UI that
works on plain shared hosting (static files only — no Docker, no server process).
**This repo has no API** (static userscripts + a generated static index — verified
twice, see `HANDOFF.md`), so this currently does not apply. Re-check if that ever
changes.

## ⭐ Standing rule — autonomy, questions up front, progress tables

- Work **autonomously** through the whole queue. Only stop for an **explicit
  decision or approval** from the owner, and then say clearly — in plain English —
  what is needed and why.
- **Gather questions up front**, at the start of a batch of work, rather than
  stopping repeatedly as each one comes up. After asking, carry on with every
  queued task that doesn't depend on the answer.
- Give **frequent progress updates** as a table of the queued tasks and the status
  of each.
- Feel free to **re-order or bundle** tasks to work efficiently.

## ⭐ Standing rule — AI-tool fallback (also a device-wide rule)

If an AI service (Claude Code, Codex, or any other — not limited to these) or one
of its agents becomes unavailable or runs out of usage credits, **hand the work to
another suitable AI tool** if that can be done without losing context or progress.
This is why `HANDOFF.md` must always be up to the minute — it is the hand-over
note. **Switch back to the main tool for the project as soon as it's available
again**, and when you do, run a **full review** of everything done in the
meantime. Cross-AI reviews (above) help catch differences in how each tool works,
but don't replace that full review.

The device-wide version of this rule is kept in
[`global-rules.md`](global-rules.md) for pasting into each AI tool's personal
settings on every machine the owner uses.

## ⭐ Standing rule — one dependency-update PR per target branch (no merge races)

When Dependabot or any GitHub security/update tool proposes dependency updates,
**all updates aimed at the same branch must arrive in a single PR** — across every
ecosystem (npm, GitHub Actions, …) and including security fixes where the tool
allows grouping. Several PRs against the same branch edit the same lockfiles and
race on merge order, so the second one conflicts or must be rebased.

- `.github/dependabot.yml` therefore uses **multi-ecosystem groups**: one group per
  target branch (`main`, `alpha`, `beta`, `release-candidate`) that holds every
  ecosystem's updates.
- Keep **"Grouped security updates"** switched on in repo settings
  (see `docs/SECURITY-SETUP.md`) so security fixes also arrive as one PR.
- If a bot nonetheless opens several PRs for one branch, merge or close them one
  at a time (merge one, let the others rebase) — don't merge several at once.
- Never add an ecosystem or entry to `dependabot.yml` without putting it in that
  branch's group. Device-wide version of this rule: `global-rules.md`.
