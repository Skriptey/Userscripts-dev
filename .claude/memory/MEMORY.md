# Memory index — Skriptey/Userscripts

In-repo Claude memory: **committed and portable across devices** (clone the repo,
get the memory). Read this at the start of a session. Add new durable facts as
`.claude/memory/<slug>.md` and a one-line pointer here.

This repo is **PRIVATE** and `.claude/` is **not mirrored** to the public repo,
so memory may hold internal project context — but still **never commit real
secrets** (tokens, keys, passwords) as a matter of hygiene.

- [Split-repo architecture](split-repo-architecture.md) — PRIVATE dev repo + generated PUBLIC mirror auto-published as KodeerderMannetjie via a short-lived GitHub App token; Free-plan constraints. Read before any repo/CI/Pages/publish work
- [Private scripts](private-scripts.md) — `.privatescript` marker excludes a script from the index AND the public mirror
- [Project setup & stack](project-setup.md) — structure, plain-JS decision, GPL-3.0, Pages distribution, security stack, pinned action versions
- [Claude in-repo convention](claude-in-repo-convention.md) — Claude context, memory, HANDOFF.md and global-rules.md live in `.claude/`, committed, never mirrored publicly; Codex side in `.OpenAI/`
- [Bunkr download mechanism](bunkr-download-mechanism.md) — how BunkrDL resolves Bunkr files NOW (advanced-view manifest by slug → per-file id+host from `/f/<slug>` → `dl.bunkr.<tld>/api/_001_v2` UNENCRYPTED → `glb-apisign.cdn.cr` sign → signed `*.cdn.cr` GET); old apidl+XOR+get.bunkrr.su path is DEAD; verified live; read before fixing BunkrDL
- [ITAM Enhancer mechanism](itam-enhancer-mechanism.md) — how ITAMenhancer reads Apple Music (MusicKit dev token + optional Media-User-Token + amp-api) on music.apple.com + Apple Music Classical; cover filenames; amp-api credits/composers have NO ISWC; verified live; read before fixing ITAMenhancer
- [Live-updating GM menu](live-updating-gm-menu.md) — reusable pattern to make userscript-manager menu labels refresh live on setting change (re-register + GM_unregisterMenuCommand); first used in ITAMenhancer v1.4.0
- [ISWC lookup feasibility](iswc-lookup-feasibility.md) — source landscape (MusicBrainz + credits.fm primary, Wikidata/MLC secondary, CISAC/paid = avoid) + human-in-the-loop seed-into-MusicBrainz architecture for the ITAM Enhancer ISWC/Works feature; researched 2026-06-17; read before building it
- [Multi-service port analysis](multi-service-port-analysis.md) — porting ITAM to 8 services (Tidal/Deezer/Discogs strong, Qobuz/Spotify medium, Amazon/YTM/Pandora weak); token-reuse via fetch/XHR hook, metadata-only, shared-core+adapter plan; researched 2026-06-17; epic = GitHub #44; read before building any port
- [Apple Music lyrics endpoint research](apple-music-lyrics-endpoint-research.md) — consensus lyrics request shape across 4 OSS impls (zhaarey 2026-06, MusanovaKit, Manzana, web player) vs ITAM's; ITAM's `/songs/{id}/{kind}` sub-path is CORRECT; adopted `extend=ttmlLocalizations` (v1.7.4); cookie-form user-token was ADVERSARIALLY REFUTED — keep the header; read before touching ITAMenhancer fetchLyricsTtml
- [ITAM zip & lyrics fixes](itam-zip-and-lyrics-fixes.md) — v1.7.1–1.7.5 gotchas: JSZip's generateAsync HANGS under Apple Music's CSP → use the in-house sync `buildStoreZip` (JSZip @require dropped); the lyrics "does nothing" was apiGet-no-timeout + the zip hang (not the endpoint); A2-LRC keeps per-word timing + Word-by-Word also saves raw `.ttml`; inline badges miss when the title is a `span`/`div` (findTitleAnchor fallback); read before touching ITAM lyrics/zip/badges
- [Harmony GTIN normalisation](harmony-gtin-normalisation.md) — Discogs stores barcodes as printed, breaking Harmony's numeric-only `?gtin=` and the MusicBrainz `barcode:` query; shared `normaliseGtin` helper (digits-only, length-gated to 8/12/13/14) duplicated across all six Harmony-linked scripts (discogs-enhancer 1.0.2, deezer/qobuz/spotify-enhancer/tidal 1.0.2, ITAMenhancer 1.7.11); read before touching buildHarmonyUrl/lookupMusicBrainzMbid in any of them
- [Branch topology](branch-topology.md) — as of 2026-11-15 alpha/beta/release-candidate are plain copies of main (fast-forward by hand; nothing builds from them) and the loose branches are merged+deleted; PR #93's red gitleaks check was caused solely by its stale alpha base predating .gitleaks.toml, not a real secret; read before targeting a PR at alpha/beta or debugging a gitleaks failure on a non-main-based PR
- [Deezer/Tidal lyrics](deezer-tidal-lyrics.md) — research, endpoints, owner decisions, Opus security-review findings and status: Deezer 1.1.0 merged (PR #119), Tidal 1.1.0 parked on `script/tidal/lyrics` (#117); never run against live services; read before touching lyrics, gw-light or Tidal token capture
- [MWBM intAppsAPI update checker](mwbm-intappsapi-update-checker.md) — API shape, public-key problem, owner decisions (keyless endpoint, one shared app, update-check only), blocked on an API-repo change; read before building #114
- [Security & update automation](security-automation.md) — Dependabot on 4 branches, auto-merge, backport; manual switches in docs/SECURITY-SETUP.md
- [One dependency PR per branch](one-dependency-pr-per-branch.md) — owner rule: group all dependency updates per target branch
