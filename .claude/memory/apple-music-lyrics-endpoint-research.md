---
name: apple-music-lyrics-endpoint-research
description: Consensus "known-working" Apple Music lyrics request shape across 4 open-source impls (zhaarey, Manzana, MusanovaKit, web-player JS) vs ITAM's — read before touching ITAMenhancer's fetchLyricsTtml.
metadata:
  type: reference
---

Research (2026-06-17) into how open-source projects fetch Apple Music lyrics, to
sanity-check ITAM Enhancer's `fetchLyricsTtml` (`scripts/ITAMenhancer/ITAMenhancer.user.js`).

**ITAM today:** `GET amp-api.music.apple.com/v1/catalog/{cc}/songs/{id}/{kind}[?l=<locale>]`
where `{kind}` ∈ {`syllable-lyrics`, `lyrics`}; headers `Authorization: Bearer <dev>`,
`Origin: https://music.apple.com`, `Media-User-Token: <token>` (header, when logged in).
Reads `data[0].attributes.ttml`.

**Consensus = ITAM's sub-path is CORRECT.** 3 of 4 impls use the identical
`/songs/{id}/{lrcType}` relationship sub-path; the 4th (Manzana) uses an
`include[songs]=lyrics,syllable-lyrics` query on the song/album instead — both work.

| Impl                                                | Shape                                                           | extend                     | locale      | Media-User-Token               | Notes                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- | -------------------------- | ----------- | ------------------------------ | ---------------------------------------------------------------------------- |
| zhaarey/apple-music-downloader (Go, pushed 2026-06) | `/songs/{id}/{lrcType}`                                         | `extend=ttmlLocalizations` | `l=` always | **Cookie** `media-user-token`  | reads `ttml` else `ttmlLocalizations`. + `Referer: https://music.apple.com/` |
| rryam/MusanovaKit (Swift)                           | `/songs/{id}/syllable-lyrics`                                   | none                       | none        | via MusicPrivilegedDataRequest | host `amp-api.music.apple.com` confirmed                                     |
| Manzana (Python, 2025-04)                           | `/{kind}s/{id}?include[songs]=albums,lyrics,syllable-lyrics&l=` | n/a (include)              | `l=`        | **header** `media-user-token`  | + `Referer`, Chrome UA                                                       |
| Apple web player (per DeepWiki/BomberFish)          | `/songs/{id}/{lrcType}?l=&extend=ttmlLocalizations`             | `ttmlLocalizations`        | `l=`        | cookie                         | BomberFish blog 403s default agents                                          |

**Two things ITAM could adopt (both optional, neither is a correctness bug):**

1. **`extend=ttmlLocalizations`** — adds translation/transliteration TTML variants
   (the response then carries `attributes.ttmlLocalizations` alongside `ttml`).
   zhaarey reads `ttml` first, falls back to `ttmlLocalizations`. ITAM only reads
   `ttml`, so without `extend` it still gets the base lyrics — fine, just no
   translations. Adding `extend=ttmlLocalizations` is low-risk and matches the
   web player.
2. **Media-User-Token as a Cookie vs header.** ITAM and Manzana send it as the
   `Media-User-Token` **header**; zhaarey and the web player send it as the
   `media-user-token` **cookie**. Both are accepted in the wild. Header is fine
   for GM_xmlhttpRequest (which can set arbitrary headers cross-origin). Note the
   web player itself relies on the browser auto-attaching the cookie. If ITAM ever
   sees 401/403 on lyrics while logged in, trying the cookie form is the fallback.
   `Referer: https://music.apple.com/` is also commonly sent (ITAM omits it; not
   required so far).

**Bottom line:** ITAM's endpoint + headers are correct and match the strongest,
most-recent reference (zhaarey, 2026-06). The only divergence is cosmetic
(no `extend=ttmlLocalizations`, header-not-cookie for the user token). If lyrics
ever "do nothing" while logged in, suspect token capture / 401, not the path.

Sources: github.com/zhaarey/apple-music-downloader (utils/lyrics/lyrics.go),
github.com/rryam/MusanovaKit (Sources/MusanovaKit/Lyrics/MusicLyricsRequest.swift),
github.com/dropcreations/Manzana-Apple-Music-Lyrics (api/api.py),
deepwiki.com/zhaarey/apple-music-downloader/11.1-lyrics-processing,
blog.bomberfish.ca/2025/05/05/apple-music-api.html.

---

**UPDATE 2026-06-18 — what the "does nothing" actually was (NOT token/401/path):**
The lyrics endpoint + headers were correct all along. Two unrelated CLIENT bugs
caused "do nothing": (1) `apiGet` set `ontimeout` but no `timeout`, so a stalled
request hung forever (fixed v1.7.2: 15s timeout + concurrent fetch); (2) the ZIP
build (`JSZip.generateAsync`) **hangs under Apple Music's page environment**, so
the album never saved (fixed v1.7.5: replaced JSZip with an in-house synchronous
STORE-zip writer, dropped the `@require`). `extend=ttmlLocalizations` + a
`ttml`-first-then-`ttmlLocalizations` read shipped in v1.7.4.

**Do NOT pursue the cookie-form user-token.** A research workflow proposed swapping
the `Media-User-Token` header for the `media-user-token` cookie to "fix a preflight
deadlock" — this was **adversarially refuted**: `GM_xmlhttpRequest` bypasses browser
CORS/preflight entirely, the working catalog fetch uses the same header on the same
host without hanging, and the `cookie` GM option is unreliable across managers. Keep
the header. See [[itam-zip-and-lyrics-fixes]].
