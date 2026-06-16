---
name: itam-enhancer-mechanism
description: How ITAM Enhancer reads Apple Music data (the player's own catalog credential + optional logged-in Media-User-Token + amp-api) — read before fixing ITAMenhancer.
metadata:
  type: reference
---

How the **ITAM Enhancer** userscript (`scripts/ITAMenhancer/`) gets data off
Apple Music. **Verified live against amp-api on 2026-06-15.** Original code —
inspired by (NOT copied from) two unlicensed scripts: uh wot's "Apple Music
Formats" gist and ToadKing's "apple-music-barcode-isrc" (both all-rights-reserved,
so their code is deliberately not reused). MagicISRC link → kepstin.

**Auth (reuses the player's own — never user-supplied):**

1. **Catalog credential** — required (`Authorization: Bearer …`). Obtained and
   cached by `getDevToken()` (GM key `am_dev_token`, keyed by its own expiry, so
   it's fetched rarely); it's the same credential the web player itself already
   uses for public catalog reads. If it stops resolving, the fix lives in
   `getDevToken()` / `scrapeBundleToken()`.
2. **Music-User-Token** — optional; the **logged-in user's own** session
   (`Media-User-Token: <token>` header). Read by `getUserToken()` from the live
   MusicKit instance (`.musicUserToken`), cookie `media-user-token` as fallback;
   null when logged out. Sent ALONGSIDE the catalog credential (never instead) so
   the user's library/region/account-gated content resolves. Anonymous catalog is
   the fallback and already returns formats, UPC and ISRCs.

**API (one call has everything):**
`GET https://amp-api.music.apple.com/v1/catalog/<cc>/<type>s/<id>?include=tracks[&extend=editorialVideo,audioTraits][&l=<locale>]`
with `Authorization: Bearer <dev>`, `Origin: https://music.apple.com` (+
`Media-User-Token` if present), via **GM_xmlhttpRequest** (cross-origin + sets
Origin). `@connect amp-api.music.apple.com`. Fields used:
`data[0].attributes.audioTraits` (album-level formats), `.upc` (barcode),
`.recordLabel`, `.copyright`, `.isMasteredForItunes`, `.releaseDate`; per-track
`data[0].relationships.tracks.data[].attributes.isrc` (album) or `.isrc` on the
song/music-video itself. `<type>` ∈ {album, song, music-video}; id is the last
numeric path segment, `<cc>` is `pathname` segment 1.

**Per-track formats (v1.3.0):** albums request `extend=editorialVideo,audioTraits`
so each track returns its own `.audioTraits` — a track CAN differ from the
album-level set (verified: album `[lossless,lossy-stereo]` vs a track
`[atmos,lossless,lossy-stereo,spatial]`). `parseEntity` stores both
`track.audioTraits` and `track.formats`; the panel adds a "Formats" column showing
badges only for tracks that differ (`traitsDiffer`), and only when toggle
`perTrackFormats` is on AND ≥1 track differs (`showBarcodeIsrc` gates the whole
table).

**MagicISRC (v1.3.0):** needs a MusicBrainz release MBID (bare ISRCs → blank
page). On user click only, `submitToMagicIsrc` → `lookupMusicBrainzMbid(upc)`:
`GET https://musicbrainz.org/ws/2/release?query=barcode:<upc>&fmt=json` with a
descriptive `User-Agent` (MB requires it; ~1 req/sec rate limit) → prefer
`status==='Official'` else `releases[0]`, take `.id`. Opens
`https://magicisrc.kepstin.ca/?mbid=<id>&isrc1=…&isrc2=…` (ISRCs in track order)
via `window.open`. No UPC / 0 releases → toast pointing at Harmony, nothing
opened. `@connect musicbrainz.org` (only @connect added; GM_xmlhttpRequest
already granted). Verified: barcode `196872361513` → MBID
`42e185d6-e293-4219-ade0-3abcc0a174d9`.

**UI:** floating launcher → details panel (mounted on document.body — reliable);
inline format badges are best-effort, anchored to the heading whose text matches
the album name (Apple's Svelte class names are volatile). SPA navigation handled
by hooking `history.pushState/replaceState` + `popstate` + a 1.5s poll.

**When it breaks:** token location/shape change → fix `getDevToken`/
`scrapeBundleToken`; API shape change → `fetchEntity`/`parseEntity`; badge
placement → `injectBadges` (panel still works); MagicISRC blank/wrong →
`lookupMusicBrainzMbid`/`submitToMagicIsrc` (MB API shape or barcode→MBID). See
[[project-setup]] and the forking/licensing notes (this is an original
reimplementation, not a fork).
