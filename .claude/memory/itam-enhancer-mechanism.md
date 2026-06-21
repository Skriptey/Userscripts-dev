---
name: itam-enhancer-mechanism
description: How ITAM Enhancer reads Apple Music data (the player's own catalog credential + optional logged-in Media-User-Token + amp-api) on music.apple.com AND classical.music.apple.com — read before fixing ITAMenhancer.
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

**Hosts & iTunes (v1.4.0, verified live 2026-06-17):** runs on TWO hosts —
`music.apple.com` AND `classical.music.apple.com` (Apple Music Classical, a live
MusicKit/Vite web app). Classical reads the **same catalog**: its album pages are
`/<cc>/album/<id>` (slug omitted) and resolve through the **identical** amp-api
endpoint with the identical shape (upc, isrc, audioTraits, artwork, editorialVideo)
— verified by scraping a token from the classical Vite bundle (`/assets/index~….js`,
matches the existing `script[crossorigin][src*="/assets/index"]` selector) and
hitting `amp-api.music.apple.com/v1/catalog/us/albums/1375814280`. So token
capture + the API call + cover-art + MagicISRC all work UNCHANGED; the only
host-specific tweak is the Harmony link (below). `itunes.apple.com` is deliberately
NOT `@match`ed: Apple 301-redirects every legacy iTunes music link
(`/<cc>/album/<slug>/<id>`, `/<cc>/album/id<id>`, `?i=<track>`) server-side to
`music.apple.com` before any page renders, so they're already covered. The
`@connect itunes.apple.com` is UNRELATED to matching and IS load-bearing — animated
cover-art HLS is hosted on `mvod.itunes.apple.com` (confirmed: editorialVideo
`.video` URLs resolve there). Don't remove it.

**Harmony normalisation (v1.4.0):** Harmony's Apple provider recognises only the
`music.apple.com` host, so `appleMusicCanonicalUrl()` rebuilds a slugless
`https://music.apple.com/<cc>/<type>/<id>` from `parsePage()` (shared catalog id →
still matches) for both Harmony spots (`openHarmony` + the panel href). Previously
they passed `location.origin + location.pathname`, which on classical would hand
Harmony an unparseable host.

**Classical Work column (v1.4.0):** classical tracks carry `attributes.workName`
and `attributes.movementName` (verified: Brett Dean _Hamlet_ track → work
"Hamlet, Act I", movement "Scene 1, …"). `parseEntity` now stores `track.workName`
and `track.movementName` (album tracks + the single song). The panel adds a
**Work** column gated on toggle `classicalInfo` (menu label "Classical Work
column", default on, under `showBarcodeIsrc`) AND `tracks.some(t => t.workName)`;
per-row cell blank when absent. Header/row column order:
`# · Title · [Work] · Artist · [Composer] · ISRC · [Formats]`. NOTE: `movementName`
is captured but deliberately NOT shown as a column — the track Title already
carries the movement inline; it surfaces only in the Copy-as-JSON export. Keep the
user-facing wording "Work" (not "work/movement") so the label matches the UI.

**Cover-art filenames (v1.4.0):** `coverSuffix(kind)` → static `Cover`, motion
`SquareCover` / `VerticalCover`. Downloads: `<artist> - <album>_Cover.<ext>`,
`…_SquareCover.mp4`, `…_VerticalCover.mp4`; ZIP entries `Cover.jpg` /
`SquareCover.mp4` / `VerticalCover.mp4` (the "All" archive stays `…_CoverArt.zip`).

**Live-updating menu (v1.4.0):** `registerMenu` → `rebuildMenu` → `buildMenu`
(declarative list). Each toggle/prompt calls `rebuildMenu()` so labels refresh
live. Needs `@grant GM_unregisterMenuCommand`; `addMenuCommand` passes
`{id, autoClose:false}` (Tampermonkey updates the caption in place and keeps the
menu open; Violentmonkey re-renders). Managers lacking GM_unregisterMenuCommand
build once and refresh labels on reload. Reusable pattern: [[live-updating-gm-menu]].

**amp-api credits/composers (probed live 2026-06-17, for the ISWC idea):** the song
endpoint exposes NO ISWC, and `composerName` is FREE TEXT (e.g. "A, B & C"). But
`?include=composers` adds a `composers` relationship (individual composer _artist_
entities — names + Apple ids only, no IPI/ISNI/ISWC) and `?include=credits` adds a
`credits` relationship of `role-categories` (performer / composer-and-lyrics /
production-and-engineering), drillable to people + roles. So Apple is a source of
structured CREDITS but NOT of ISWCs — any ISWC must come from elsewhere (MusicBrainz
already has it, or an external ISWC DB; CISAC ISWCNet has no free/clean API).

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

**Library-view entity capture (v1.7.8):** on `…/library/albums` the selected album
opens in a side detail pane while the URL stays `/library/albums` (no id), so
`parsePage()` (URL-only) returned null → "open an album first" + no badges.
`installEntityCapture()` passively wraps `unsafeWindow.fetch` + `XMLHttpRequest.prototype.open`
(read-only, always calls through) to read the URL of the page's OWN catalog request
(`CATALOG_RE` → `/v1/catalog/{cc}/{albums|songs|music-videos}/{id}`), strips the
plural `s` → singular type, and stores `capturedEntity`. `parsePage()` falls back to
it; `onRoute()` is re-keyed on path **+** effective entity (was path-only) and nudged
via `queueMicrotask(onRoute)` on capture, so selecting a different library album (no
URL change) re-injects. @run-at is `document-idle`, so the wrap installs after the
app loads — fine because library selections fire NEW fetches after install (XHR
prototype wrap catches any timing; fetch wrap works unless the app closured the
global). Library album requests (`/v1/me/library/albums/l.xxx`) are deliberately NOT
matched — we need the catalog id.

**Launcher banner clearance + badge retry (v1.7.9):** `adjustLauncherForBanner()`
raises the floating `#itam-launch` button above any full-width fixed/sticky bar
Apple pins to the bottom (e.g. the "choose another country" locale prompt) — detected
by hit-testing a bottom-left point (`document.elementsFromPoint(vw*0.2, vh-6)`) for a
near-full-width bottom element; sets `style.bottom = height+12` else 16px. Run each
`onRoute` tick + on `resize`. Separately, `placeHeaderUI` no longer GIVES UP after 30s
of never placing — it downgrades the chatty MutationObserver to a slow 4s poll for the
route's lifetime, so a late/awkward header still gets badges (a cause of the recurring
"inconsistent badges" reports). If badges still miss, the `findTitleAnchor` diagnostic
`[ITAM] header UI: no title anchor … <main> headings: …` names the layout.

**When it breaks:** token location/shape change → fix `getDevToken`/
`scrapeBundleToken`; API shape change → `fetchEntity`/`parseEntity`; badge
placement → `injectBadges` (panel still works); MagicISRC blank/wrong →
`lookupMusicBrainzMbid`/`submitToMagicIsrc` (MB API shape or barcode→MBID). See
[[project-setup]] and the forking/licensing notes (this is an original
reimplementation, not a fork).
