# ITAM Enhancer

**iTunes / Apple Music Enhancer** — on [music.apple.com](https://music.apple.com)
album, song and music-video pages it surfaces the data the web player already
has but doesn't show: **available audio formats**, the **barcode (UPC)**, and
**per-track ISRCs** — with one-click copy and a [MagicISRC](https://magicisrc.kepstin.ca/)
link. It also adds **inline album-header buttons**, a **[Harmony](https://harmony.pulsewidth.org.uk/)
cross-service lookup**, and **cover-art download**.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) or
   [Violentmonkey](https://violentmonkey.github.io/).

   ➡️ **[Install ITAM Enhancer](https://skriptey.github.io/Userscripts/ITAMenhancer/ITAMenhancer.user.js)**

2. Open any Apple Music album and you're set — no login or configuration needed.

## What it does

- **Inline album-header buttons** — a button row appears in the album header
  (after the format badges): **Barcode & ISRCs** (opens the panel), **Download
  cover art**, and **Harmony ↗**. Each is independently toggleable.
- **Format badges** — shows the album's `audioTraits` as badges (Lossless,
  Hi-Res Lossless, Dolby Atmos, Spatial Audio, …) inline near the title (toggle
  in settings) and in the details panel.
- **Details panel** — a floating **“ITAM ▾”** button (bottom-right) opens a panel
  with: formats, **barcode (UPC)**, record label, copyright, release date,
  Mastered-for-iTunes, and a **track table with ISRCs** (plus the cover-art and
  Harmony actions).
- **One-click copy** — copy the barcode, any single ISRC (click it), **all
  ISRCs**, or the whole record **as JSON**.
- **MagicISRC** — one click to open the album's ISRCs in kepstin's MagicISRC.
- **Harmony lookup** — opens a [Harmony](https://harmony.pulsewidth.org.uk/)
  release lookup for the album with the main providers pre-selected and the
  album's UPC pre-filled (album pages).
- **Cover-art download** — saves the **highest-resolution** static cover as
  `<artist> - <album>_cover.jpg`. When the album has **animated (motion)
  artwork**, the button becomes a dropdown — **Static**, **Square animated**,
  **Vertical animated**, or **All**. Animated covers download as `.mp4`
  (Apple serves them as unencrypted fMP4 over HLS). **All** bundles everything
  into `<artist> - <album>_CoverArt.zip` at the **L** resolution; at **XL/Max**
  the (huge) animated files save separately instead of zipping. Resolution is
  set via the **Animated cover-art resolution** menu item (**L** 1080 ·
  **XL** 2160 · **Max** highest).
- Works on **album**, **song**, and **music-video** pages, across all storefronts,
  and follows Apple Music's in-app (single-page) navigation. The floating
  launcher is always available as a fallback if Apple's layout shifts.

## Settings

Open your userscript manager's menu (its toolbar icon, on an Apple Music page):

| Setting                        | Default            | Notes                                                                           |
| ------------------------------ | ------------------ | ------------------------------------------------------------------------------- |
| Show audio formats             | `on`               | Master toggle for the format badges (inline + in the panel).                    |
| Show barcodes (UPC) & ISRCs    | `on`               | Master toggle for the barcode + per-track ISRC section (and the header button). |
| Inline format badges           | `on`               | Sub-option of _Show audio formats_: also inject badges near the album title.    |
| Integrate Harmony lookup       | `on`               | The **Harmony ↗** header/panel button (album cross-service lookup).             |
| Download cover art button      | `on`               | The **Download cover art** header/panel control (static + animated dropdown).   |
| Animated cover-art resolution  | `L`                | Cycle **L** (1080) → **XL** (2160) → **Max** (highest). XL/Max are very large.  |
| Locale override                | storefront default | Apple Music locale (e.g. `en-US`, `ja-JP`) for the API.                         |
| Clear cached Apple Music token | —                  | Forget the cached developer token (re-captured on next use).                    |

Each feature set can be turned on/off independently from the userscript manager's
menu; the panel and badges render only the enabled sets.

## How it works (for maintainers)

Verified live against `amp-api` on 2026-06-15. Apple Music's web player calls
Apple's catalog API with **two** tokens, and ITAM Enhancer reuses the player's
**native** tokens — you never log in or paste anything:

- **Developer token** (`Authorization: Bearer …`) — always required (identifies
  the app); the MusicKit JWT (`iss: AMPWebPlay`, ES256). Captured from a valid
  cache → the live `MusicKit.getInstance().developerToken` → failing that, by
  scraping the app bundle (`/assets/index~*.js`, a `script[crossorigin]`). Cached
  keyed by its own JWT `exp`, so the heavy bundle fetch is rare.
- **Music-User-Token** (`Media-User-Token: …`) — optional; the logged-in user's
  session, read from the MusicKit instance (cookie fallback) and sent **when
  available** so account/region/library-gated content resolves. Logged out →
  omitted (anonymous catalog is the fallback). It never replaces the developer
  token; it rides alongside it.

One request returns everything:
`GET https://amp-api.music.apple.com/v1/catalog/<cc>/<type>s/<id>?include=tracks&extend=editorialVideo`
→ `attributes.audioTraits` (formats), `attributes.upc` (barcode),
`relationships.tracks.data[].attributes.isrc`, `attributes.artwork` (the cover-art
URL template, expanded to its native max resolution), `attributes.editorialVideo`
(animated/motion artwork — HLS streams), plus label/copyright/dates. The call uses
`GM_xmlhttpRequest` (cross-origin + lets us set `Origin`); static art is fetched
the same way from `*.mzstatic.com`. **Animated artwork** is unencrypted fMP4 over
HLS on `mvod.itunes.apple.com`: a variant is chosen by the L/XL/Max setting, then
the init + media segments are concatenated into a playable `.mp4` (no decrypt or
transcode). The Harmony button just opens a URL (no extra network access).

If it breaks: Apple may rotate the token location or API shape — check
`getDevToken`/`scrapeBundleToken` and `fetchEntity`/`parseEntity`. Apple Music's
DOM classes are volatile, so inline badge placement is best-effort (anchored to
the heading text); the panel is the reliable path.

## Attribution

Original implementation — **no code copied** from the works that inspired it
(both are unlicensed / all rights reserved, so their code is deliberately not
reused):

- **Apple Music Formats** by uh wot — <https://gist.github.com/uhwot/1b97f5b806fdf1424377ddb86446d912>
  (itself based on [bunnykek/AppleMusic-Formats-Extension](https://github.com/bunnykek/AppleMusic-Formats-Extension))
- **Apple Music Barcodes/ISRCs** by ToadKing — <https://github.com/ToadKing/apple-music-barcode-isrc>
- **MagicISRC** by kepstin — <https://magicisrc.kepstin.ca/>

## Security & permissions

- **Grants:** `GM_xmlhttpRequest` (call amp-api with `Origin`/`Authorization`),
  `GM_addStyle` (UI), `GM_setClipboard` (copy buttons), `GM_getValue`/`GM_setValue`
  (settings + token cache), `GM_registerMenuCommand` (settings), `GM_notification`
  (toasts), `unsafeWindow` (read the page's MusicKit tokens).
- **Cross-origin hosts (`@connect`):** `amp-api.music.apple.com` (catalog API),
  `mzstatic.com` (static cover art), `itunes.apple.com` (animated-artwork HLS on
  `mvod.itunes.apple.com`). The app bundle is fetched same-origin; the Harmony
  button opens a URL (no fetch).
- **`@require`:** [JSZip 3.10.1](https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js)
  from cdnjs (pinned, immutable versioned URL) — only used to bundle the "All"
  cover-art ZIP. No remote code is fetched at runtime.
- **No data exfiltration / no unsafe DOM:** the captured tokens are sent only to
  Apple's own API; all UI is built with `textContent` (no `innerHTML`). The
  developer token is cached locally (GM storage); the user token is read per
  session and never stored. Cover art (static and animated) is downloaded straight
  to the user's machine; nothing is sent to any third party.

## License

GPL-3.0-or-later — see the repository [LICENSE](../../LICENSE).
