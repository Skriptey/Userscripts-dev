---
name: iswc-lookup-feasibility
description: Feasibility + source landscape for looking up ISWCs by title+writer and seeding Works/credits into MusicBrainz from a userscript (researched 2026-06-17). Read before building the ITAM Enhancer ISWC feature.
metadata:
  type: reference
---

Can a userscript look up a work's **ISWC** from Apple Music's title + writer list
and help add Works/credits to **MusicBrainz**? **Yes — as a propose-and-confirm
feature, never auto-commit.** Researched live 2026-06-17 (7-agent workflow). Apple
exposes title + structured writers (names only, NO IPI/ISNI) + structured credits,
but NO ISWC — see [[itam-enhancer-mechanism]] (amp-api credits/composers note).

## Source tiers (for a free, ToS-clean, userscript-reachable, human-in-the-loop design)

- **PRIMARY — MusicBrainz** (read + seed-target). `GET /ws/2/work?query=work:"T" AND
artist:"WRITER"&fmt=json` → results with `score` (0–100 confidence) + writer
  relations + an `iswcs` array **present only when known** (partial coverage). NO
  CORS → must use `GM_xmlhttpRequest` + `@connect musicbrainz.org`, ≤1 req/sec,
  descriptive UA. Writer ISNI/IPI need a 2nd call `/ws/2/artist/{MBID}`. Free, CC0.
- **PRIMARY — credits.fm / iswc.fm** (`api.credits.fm/v1`). Free, no-signup,
  **CORS-enabled** JSON (plain `fetch()`), returns ISWC + writer names; aggregates
  CISAC+MLC+MB → best gap-filler when MB lacks an ISWC. Caveats: noisy (cover/remix
  junk → rank + fuzzy-match writers), **CC-BY 4.0** (show attribution), data NOT CC0
  so treat as a **verified hint, not a machine import** into MB; ~30/10 req-per-min
  keyless. (Re-verify endpoint shape at build time.)
- **SECONDARY — Wikidata** (P1827=ISWC, P86=composer, P676=lyricist, **P435=MB work
  MBID**). WDQS SPARQL, CORS `*`, key-less, CC0. Ultra-precise, tiny corpus
  (~11k ISWC works) → low recall; great first pass because P435 bootstraps MB
  seeding. Descriptive UA; GM_xhr dodges Apple Music CSP.
- **SECONDARY — MLC** `public-api.themlc.com/search/songcode` (US, 50M+ works,
  ISWC+writers+IPI, permissive ToS, CORS `*`) **but needs a per-user Bearer JWT**
  (`POST /oauth/token`) → ship only as a **power-user opt-in where the user pastes
  their OWN creds** via the GM menu. Never embed a shared key.
- **FALLBACK (deep-link only, manual)** — ASCAP ACE / BMI Songview web UIs (no
  sanctioned API; BMI has F5/TSPD anti-bot). MB Postgres **data dumps** = full local
  title+writer index but multi-GB/offline → only via a companion backend/proxy.
- **AVOID** — **CISAC ISWCNet** (authoritative but ToS **explicitly forbids**
  automation/scraping, ReCaptcha, no CORS, paid institutional API) → human deep-link
  only. **Paid aggregators** Soundcharts/Music Story/Quansic-Luminate (paid key in a
  public script = secret-exposure + cost-leak); Musixmatch (no ISWC free); **Jaxsta
  shut down 2025-12-17**. SOCAN/GEMA repertoire have explicit anti-scrape clauses.

## Reliability

Title-only is useless (728 "Hold On" works in MB). **Title + writer-surname**
collapses ambiguity well (Wikidata "Hold On" → 8). Use MB `score` + cross-source
corroboration + fuzzy writer-match vs Apple's writer set to gate **HIGH/MEDIUM/LOW**
confidence. A correct work legitimately often has NO ISWC anywhere → that's a signal
to **contribute** one, not a failure. **Human must confirm** before any MB edit.

## Recommended architecture (two userscripts, all human-in-the-loop)

1. **Apple-side (ITAM):** harvest title + writers + credits; normalise writer names
   (accents, "Last, First", `&`/initials, mononyms/bands).
2. **Lookup chain (free, from Apple side):** Wikidata SPARQL → MB read (`score`) →
   credits.fm enrich → (opt-in) MLC with user's own creds. Merge → deduped
   candidates `{iswc, title, writers[], source, confidence}`.
3. **Confirmation UI (mandatory):** show ranked candidates + writers + source/
   confidence badges + CC-BY attribution; user picks (or "none"). Nothing proceeds
   without the click.
4. **MB-side companion userscript (musicbrainz.org, user already logged in):** seed
   the missing ISWC on an existing work (deep-link work edit, `edit-work.iswcs.0`),
   OR seed Add-Work `/work/create` (`edit-work.name/.iswcs.0/.type_id/.language_id`),
   writer rels (`rels.N.target/.type/.attributes/.direction`), and the "recording of"
   rel; OR the native Relationship Editor → Tools → **"Batch-create new works"** for
   bulk. User clicks **"Enter edit"** every time.

## Hard rules / legal

- MB **bot regime** (Bot registration, ≤1000 edits/day, open-source) applies ONLY to
  AUTONOMOUS submission. Form-seeding/batch-create/reledit-staging = normal human
  edits **because the human clicks the final submit** — this is exactly why the
  human-in-the-loop choice is compliant. **Never auto-click submit in a loop.**
- Do NOT machine-import credits.fm/MLC/CISAC ISWC values into MB as fact (provenance:
  not CC0) — surface as a hint the human verifies + enters. Show CC-BY attribution.
- CISAC/PROs: deep-link the human only; never auto-query. Honor MB 1 req/sec + UA.

## Open decisions (before building)

Default source mix + per-source GM toggles; MLC opt-in (user creds) yes/no; optional
companion backend/proxy (only path to full MB-dump recall); confidence thresholds +
whether any tier may pre-select (still needs a click); scope (ISWC-on-existing-work →
full Add-Work+rels → recording credits, staged); writer-normalisation rules; which
deep-link fallbacks to expose; and the slug/branch/issue split (ITAM enhancement vs a
new MB-side companion script). Reusable menu pattern: [[live-updating-gm-menu]].
