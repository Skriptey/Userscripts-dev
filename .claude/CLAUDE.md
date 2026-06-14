# Skriptey/Userscripts — house rules for Claude

Repo-specific conventions. These apply on top of the user's global
`~/.claude/CLAUDE.md` (security review, git-safety, secret-handling rules etc.).

## What this repo is

A collection of **browser userscripts**, authored as **plain JavaScript with no
build step** (Option 1). The `scripts/<slug>/<slug>.user.js` file is exactly what
users install — never minify, bundle, or transpile the shipped scripts.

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
machine-local. ⚠️ **This is a public repo** — never put secrets, tokens, or
private notes in `.claude/memory/`; keep it to non-sensitive project facts.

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

## ⭐ Standing task — keep `.gitignore` current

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
