# Tidal Enhancer

The **Tidal sibling of [ITAM Enhancer](../ITAMenhancer/)**. On
[listen.tidal.com](https://listen.tidal.com) / [tidal.com](https://tidal.com) album
and track pages it surfaces what the player has but doesn't show: **audio quality**
(Lossless / Hi-Res / Dolby Atmos / 360), the **barcode (UPC)** and **per-track
ISRCs** — with one-click copy and a [MagicISRC](https://magicisrc.kepstin.ca/) link —
plus **full credits**, a **[Harmony](https://harmony.pulsewidth.org.uk/)
cross-service lookup**, **high-resolution cover-art download**, and (opt-in, for
logged-in subscribers) **line-synced or plain lyrics download**.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) or
   [Violentmonkey](https://violentmonkey.github.io/).

   ➡️ **[Install Tidal Enhancer](https://skriptey.github.io/Userscripts/tidal/tidal.user.js)**

2. Open any Tidal **album** or **track** page — no login needed for everything except
   lyrics (the rest reads public catalog data).

## What it does

- **Inline header buttons** — **Barcode & ISRCs** (opens the panel), **Download cover
  art**, and **Harmony ↗**, plus quality badges near the title. Each is independently
  toggleable; a floating **Tidal ▾** launcher is always available as a fallback.
- **Quality badges** — **Lossless / Hi-Res Lossless / Dolby Atmos / 360 Reality
  Audio**, from Tidal's `audioQuality` + `mediaMetadata.tags` + `audioModes` (album
  and per-track).
- **Barcode (UPC)** and **per-track ISRCs**, in a clean table.
- **Credits** — full per-role credits (producer / composer / engineers / performers …)
  from Tidal's credits endpoint.
- **One-click copy** — barcode, a single ISRC (click it), all ISRCs, or the whole
  record as JSON.
- **MagicISRC** — resolves the album's **MusicBrainz release** by its barcode, then
  opens MagicISRC pre-filled (only when you click).
- **Harmony lookup** — opens a Harmony release lookup for the Tidal album + its UPC.
  As of v1.0.2 the UPC is passed through a shared **barcode normaliser** (strips
  formatting, length-gates to a plausible GTIN) before reaching Harmony or the
  MusicBrainz lookup — defensive hardening for the same class of bug that hit
  [Discogs Enhancer](../discogs-enhancer/README.md), since Tidal's own API is
  usually clean but not contractually guaranteed to be.
- **Cover-art download** — saves the high-resolution cover as
  `<artist> - <album>_Cover.jpg`.
- **Download Lyrics** _(off by default; logged-in subscribers)_ — a header chip and
  panel button with **Line-by-Line Lyrics** (`.lrc`, time-stamped) and **Static
  Lyrics** (`.txt`). Tidal has no word-by-word timing, so there is no word option.
  Several files become one ZIP (`<artist> - <album>_Lyrics_<tier>.zip`); each file is
  named `<disc> - <NN> - <title>`. Tracks without timing fall back to static text.
  Lyrics are licensed content: **personal use only**.

## Settings

Userscript-manager menu (toolbar icon, on a Tidal page); labels update live in current
Tampermonkey/Violentmonkey:

| Setting                    | Default | Notes                                               |
| -------------------------- | ------- | --------------------------------------------------- |
| Show audio quality         | on      | Quality badges (inline + panel).                    |
| Inline quality badges      | on      | Inject badges near the title.                       |
| Show barcode (UPC) & ISRCs | on      | Barcode + per-track ISRC section/button.            |
| Show credits               | on      | Full per-role credits in the panel.                 |
| Download cover art button  | on      | High-res cover-art download.                        |
| Integrate Harmony lookup   | on      | The **Harmony ↗** button (albums).                  |
| Download Lyrics button     | **off** | Line-by-line / static lyrics download (see below).  |
| Country code               | `US`    | Tidal storefront for the catalog API (e.g. GB, DE). |

## How it works (for maintainers)

Verified live against `api.tidal.com` on 2026-06-17. The web player reads catalog data
from **`api.tidal.com/v1`**, which is **CORS-open** (`Access-Control-Allow-Origin: *`),
so the script calls it with a plain `fetch()` — no `GM_xmlhttpRequest`, no `@connect`. A
public, login-free **app token** (`X-Tidal-Token`) authorises catalog reads (quality,
UPC, ISRC, credits, cover). If Tidal rotates the token, update the `TOKEN` constant (or
capture the live player's bearer). Cover art comes from **`resources.tidal.com`** (also
CORS-open). The **only** cross-origin call is the MusicBrainz barcode→MBID lookup for
MagicISRC (`GM_xmlhttpRequest` + the required descriptive User-Agent → `@connect
musicbrainz.org`), made **only on an explicit click**. The UPC is normalised to a
bare digit string (`normaliseGtin`) before it's used in the Harmony URL or the
MusicBrainz `barcode:` query. Every network call has a 15 second limit (`gmRequest` for
`GM_xmlhttpRequest`, `fetchJson` for page fetches) — the MusicBrainz lookup previously
had an `ontimeout` handler but no `timeout:` value, so it could never fire (fixed).

### Lyrics and the session capture

Lyrics need the user's **own login token**; the public `X-Tidal-Token` is refused for
them. Tidal now stores its login details **encrypted** in `localStorage`, so the script
cannot read the token from storage. Instead (Section 0 of the script) it wraps the
page's `fetch` and `XMLHttpRequest.open`/`setRequestHeader` **at document-start** and
**reads** the `Authorization: Bearer …` header and the `countryCode` query value from
the player's own requests to Tidal. The `countryCode` is the user's real storefront and
is used for lyrics ahead of the **Country code** setting (which is the fallback).

Per track the script asks **`openapi.tidal.com/v2/tracks/<id>/relationships/lyrics`**
(what Tidal's player uses; `lrcText` + `text`) and only if that fails outright (network
error, timeout, 5xx, unreadable reply) **`api.tidal.com/v1/tracks/<id>/lyrics`**
(`subtitles` + `lyrics`). A clean "no lyrics" (404, empty list, a status other than
`OK`) is not retried. `parseLrc` handles several timestamps on one line, skips tag
lines such as `[ar:…]`, keeps blank timed lines (instrumental gaps) and **sorts by
time**. No LRC header tags are written. At most 4 tracks are fetched at once.

The offline tests (`npm test`, `tools/test-lyrics.mjs`) cut the real functions out of
this script and check the parser, the request logic with a fake network, and the
session-capture hook (host allow-list, pass-through behaviour, no body access, no
token logging/storage), using made-up lyrics.

## Security & permissions

- **Grants:** `unsafeWindow` (to see the page's real `fetch`/`XMLHttpRequest`; used for
  the session capture only — see below), `GM_xmlhttpRequest` (the MusicBrainz lookup only), `GM_addStyle`,
  `GM_setClipboard`, `GM_registerMenuCommand`/`GM_unregisterMenuCommand`/`GM_getValue`/
  `GM_setValue` (settings), `GM_notification`, `GM_info`.
- **`@connect`:** only `musicbrainz.org` (barcode lookup; sends just the public
  barcode, no tokens). The Tidal API, the lyrics endpoints + cover art are read with a
  plain CORS `fetch()`. Lyric text goes only into downloaded files — never into the
  page or the console.
- **`@run-at document-start`:** needed so the capture (installed only when Download
  Lyrics is on) is in place before the player's first request (Spotify and Qobuz Enhancer do the same). Everything else starts at
  page-ready.
- **Session capture is read-only and narrow:** the wrappers look only at the URL and
  headers of requests to an explicit list of Tidal hosts (`api.tidal.com`,
  `openapi.tidal.com`, `listen.tidal.com`, `tidal.com`, `www.tidal.com`) — never at a
  request body or a response — and pass every call through unchanged (same arguments,
  same return value, all inside `try`/`catch`). If hooking fails the script carries on
  without it. The token is kept **in memory only**: never saved (`GM_setValue`),
  logged, shown, put in "Copy as JSON" or an error message, and only ever sent back to
  `api.tidal.com` / `openapi.tidal.com` for the lyrics calls.
- **No unsafe DOM / no data exfiltration:** all UI is built with `textContent` (no
  `innerHTML`); nothing is sent to any third party except the explicit MusicBrainz
  lookup. No `@require`, no remote code.

## Troubleshooting

- **Download Lyrics says "No Tidal session seen yet. Log in, then reload the page and
  play or open anything once."** — no session has been captured yet. The capture is only
  installed when **Download Lyrics button** was already on as the page loaded, so after
  switching it on, reload the Tidal page, then play or open any track and click again.
- **"Tidal session refreshed. Try again in a moment."** — your token had expired and
  was dropped; the player's next request supplies a fresh one.
- **"Tidal didn't allow lyrics for this account (a paid subscription is needed)."** —
  Tidal answered 401/403 for lyrics. Lyrics need a logged-in, subscribed account.
- **"No lyrics returned for this release"** — Tidal has none for those tracks
  (instrumentals, or not licensed in your storefront).
- **Right-to-left lyrics (Arabic, Hebrew)** are saved exactly as Tidal sends them; LRC
  and TXT cannot mark text direction, so some editors show them left-to-right.

## License

GPL-3.0-or-later — see the repository [LICENSE](../../LICENSE).
