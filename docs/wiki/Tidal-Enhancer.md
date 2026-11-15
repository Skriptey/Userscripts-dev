# Tidal Enhancer

The **Tidal sibling of [ITAM Enhancer](ITAMenhancer)**. On
[listen.tidal.com](https://listen.tidal.com) / [tidal.com](https://tidal.com) album &
track pages it surfaces **audio quality** (Lossless / Hi-Res / Dolby Atmos / 360), the
**barcode (UPC)** and **per-track ISRCs** (copy + [MagicISRC](https://magicisrc.kepstin.ca/)),
**full credits**, a **[Harmony](https://harmony.pulsewidth.org.uk/)** cross-service
lookup, **high-res cover-art download**, and (opt-in, subscribers) **lyrics download**.

- **Install:** <https://skriptey.github.io/Userscripts/tidal/tidal.user.js>
- **Source & README:** [`scripts/tidal/`](https://github.com/Skriptey/Userscripts/tree/main/scripts/tidal)

## Quick start

1. Install [Tampermonkey](https://www.tampermonkey.net/) or
   [Violentmonkey](https://violentmonkey.github.io/), then Tidal Enhancer.
2. Open any Tidal **album** or **track** — quality badges appear near the title and a
   floating **Tidal ▾** button (bottom-right) opens the details panel. **No login
   needed** for everything except lyrics (it reads public catalog data).

## Features

- **Quality badges** — Lossless / Hi-Res Lossless / Dolby Atmos / 360 Reality Audio,
  album-level and per-track.
- **Barcode (UPC)** + **per-track ISRCs** in a table; copy one, all, or the whole
  record as JSON.
- **Credits** — full per-role credits (producer / composer / engineers / performers).
- **MagicISRC** — resolves the MusicBrainz release by barcode, then opens MagicISRC.
- **Harmony lookup** — cross-service release lookup for the Tidal album + UPC.
- **Cover-art download** — high-resolution JPEG.
- **Download Lyrics** _(off by default; needs a logged-in subscription)_ — pick
  **Line-by-Line Lyrics** (time-stamped `.lrc`) or **Static Lyrics** (`.txt`). Tidal has
  no word-by-word timing, so there is no word option. An album becomes one ZIP; each
  file is `<disc> - <NN> - <title>`. Tracks without timing are saved as static text.
  Lyrics are licensed: personal use only.

## Settings

Userscript-manager menu (labels update live): **Show audio quality**, **Inline quality
badges**, **Show barcode (UPC) & ISRCs**, **Show credits**, **Download cover art
button**, **Integrate Harmony lookup**, **Download Lyrics button** (off by default), and **Country code** (Tidal storefront for the
catalog API, default `US`).

## Lyrics: how to use them

1. Switch on **Download Lyrics button** in the userscript menu, then reload the page.
2. Make sure you are logged in to Tidal. If you only just opened the page, play or open
   anything once so the script has seen your session.
3. On an album or track page choose **Download Lyrics ▾** then **Line-by-Line** or
   **Static**.

If you are not logged in (or have not played anything yet) the button still shows and
tells you what to do when clicked. The script reads your session from the player's own
requests to Tidal (it cannot read it from storage because Tidal encrypts that). It does
this read-only, only for Tidal's own servers, and keeps it in memory — it is never
saved, logged, shown or exported, and is only sent back to Tidal for the lyrics
requests. Your real storefront (country) is taken from the same requests.

## Notes

Reads Tidal's **CORS-open** `api.tidal.com/v1` with a public, login-free app token — no
account needed for the catalog features (lyrics use your own session, see above). The
script now starts at `document-start` (with `unsafeWindow`) so it can see the player's
first request. The only third-party call is the MusicBrainz barcode lookup for
MagicISRC (on click). As of v1.0.2 the UPC is normalised to a bare digit string before
the Harmony/MusicBrainz handoff (defensive hardening shared with the other
Harmony-linked scripts). See the per-script
[README](https://github.com/Skriptey/Userscripts/blob/main/scripts/tidal/README.md).
