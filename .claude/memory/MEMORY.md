# Memory index — Skriptey/Userscripts

In-repo Claude memory: **committed and portable across devices** (clone the repo,
get the memory). Read this at the start of a session. Add new durable facts as
`.claude/memory/<slug>.md` and a one-line pointer here.

⚠️ **Public repo** — everything here is world-readable. Non-sensitive project
facts only; never secrets, tokens, or private notes.

- [Project setup & stack](project-setup.md) — structure, plain-JS decision, GPL-3.0, Pages distribution, security stack, pinned action versions
- [Claude in-repo convention](claude-in-repo-convention.md) — Claude context + memory live in `.claude/`, committed; public-repo caveat
- [Bunkr download mechanism](bunkr-download-mechanism.md) — how BunkerDL resolves Bunkr files (advanced-view manifest + apidl \_001_v2 + XOR + get.bunkrr.su referer); verified live; read before fixing BunkerDL
- [ITAM Enhancer mechanism](itam-enhancer-mechanism.md) — how ITAMenhancer reads Apple Music (MusicKit dev token + optional Media-User-Token + amp-api); verified live; read before fixing ITAMenhancer
