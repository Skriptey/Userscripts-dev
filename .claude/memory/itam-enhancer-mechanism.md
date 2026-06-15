---
name: itam-enhancer-mechanism
description: How ITAM Enhancer reads Apple Music data (MusicKit dev token + optional Media-User-Token + amp-api) — read before fixing ITAMenhancer.
metadata:
  type: reference
---

How the **ITAM Enhancer** userscript (`scripts/ITAMenhancer/`) gets data off
Apple Music. **Verified live against amp-api on 2026-06-15.** Original code —
inspired by (NOT copied from) two unlicensed scripts: uh wot's "Apple Music
Formats" gist and ToadKing's "apple-music-barcode-isrc" (both all-rights-reserved,
so their code is deliberately not reused). MagicISRC link → kepstin.

**Two tokens (the player's own — captured, never user-supplied):**

1. **Developer token** — required; `Authorization: Bearer <JWT>`. JWT has
   `iss: AMPWebPlay`, `alg: ES256`. Captured by `getDevToken()`: valid cache →
   `unsafeWindow.MusicKit.getInstance().developerToken` → scrape the app bundle
   (`script[crossorigin][src*="/assets/index"]`, fetched same-origin) for the
   first `eyJ…` matching iss/alg. Cached in GM under `am_dev_token` as
   `{token, exp}` keyed by the JWT's own `exp` (valid ~months, so bundle fetch is
   rare).
2. **Music-User-Token** — optional; `Media-User-Token: <token>` header. Read by
   `getUserToken()` from the live MusicKit instance (`.musicUserToken`), cookie
   `media-user-token` as fallback; null when logged out. Sent ALONGSIDE the dev
   token (never instead of it) so library/region/account-gated content resolves.
   Anonymous (dev-token-only) catalog is the fallback and already returns formats,
   UPC and ISRCs.

**API (one call has everything):**
`GET https://amp-api.music.apple.com/v1/catalog/<cc>/<type>s/<id>?include=tracks[&l=<locale>]`
with `Authorization: Bearer <dev>`, `Origin: https://music.apple.com` (+
`Media-User-Token` if present), via **GM_xmlhttpRequest** (cross-origin + sets
Origin). `@connect amp-api.music.apple.com`. Fields used:
`data[0].attributes.audioTraits` (formats), `.upc` (barcode), `.recordLabel`,
`.copyright`, `.isMasteredForItunes`, `.releaseDate`; per-track
`data[0].relationships.tracks.data[].attributes.isrc` (album) or `.isrc` on the
song/music-video itself. `<type>` ∈ {album, song, music-video}; id is the last
numeric path segment, `<cc>` is `pathname` segment 1.

**UI:** floating launcher → details panel (mounted on document.body — reliable);
inline format badges are best-effort, anchored to the heading whose text matches
the album name (Apple's Svelte class names are volatile). SPA navigation handled
by hooking `history.pushState/replaceState` + `popstate` + a 1.5s poll.

**When it breaks:** token location/shape change → fix `getDevToken`/
`scrapeBundleToken`; API shape change → `fetchEntity`/`parseEntity`; badge
placement → `injectBadges` (panel still works). See [[project-setup]] and the
forking/licensing notes (this is an original reimplementation, not a fork).
