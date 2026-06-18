---
name: itam-zip-and-lyrics-fixes
description: ITAM Enhancer gotchas fixed in v1.7.1–1.7.5 — JSZip hangs under Apple Music's CSP (use the in-house sync ZIP writer), the lyrics download bug chain, and the inline-badge title anchor.
metadata:
  type: reference
---

Hard-won operational facts for `scripts/ITAMenhancer/ITAMenhancer.user.js`, from live in-browser testing (2026-06-17/18, v1.7.1→1.7.5). See also [[apple-music-lyrics-endpoint-research]].

## JSZip hangs under Apple Music — use `buildStoreZip` (no dependency)

`JSZip.generateAsync({type:'blob'})` **never resolves** on `music.apple.com` (most likely Apple's CSP starving JSZip's async pipeline). It works fine elsewhere (e.g. BunkrDL), so it's environment-specific, not a JSZip bug. Symptom: an album lyrics/cover-art download "zips… then times out → dozens of individual file prompts" (which Chrome/Edge then throttle after ~10). **Fix (v1.7.5):** a hand-rolled **synchronous** STORE-only ZIP writer `buildStoreZip(files)` (local headers + CRC-32 + central directory + EOCD; `{name,text}` or `{name,bytes}`) — a sync writer can't hang. **The JSZip `@require` was removed entirely** (ITAM now has zero runtime deps). Verified with `unzip -t`. If any other Apple-Music script needs a ZIP, reuse this pattern, NOT JSZip.

## The lyrics "does nothing" was TWO separate client bugs (not the endpoint)

1. `apiGet` declared `ontimeout` but never set a `timeout` value → a stalled request hung forever, no callback, no log (v1.7.2: pass a 15s `timeout`; tag `err.status`; fetch tracks concurrently with `Promise.all`).
2. The ZIP build hung (above). After fetches succeed, `buildStoreZip` is the only post-fetch step — so once #1 was fixed, #2 was the remaining "fetch all OK then nothing happens".
   Diagnostics added: `[ITAM] lyrics fetch → <url>`, per-track `ok (N chars)`/status/`timeout`, a per-tier tally `word=N line=M static=K`, and zip `zipping N…`/`zip ready (N bytes)`. **Logs counts/sizes/URLs only — never lyric content (copyright).**

## Word-by-word fidelity (v1.7.4)

- The Word-by-Word `.lrc` is an **enhanced "A2" LRC** that embeds per-word timestamps (`[mm:ss.xx]<mm:ss.xx>word …`) — "LRC" is NOT line-only, so word timing IS preserved when `parseLyricsTtml` finds `<span begin=…>` inside `<p>`.
- **User decision (confirmed):** Word-by-Word saves **both** the `.lrc` AND Apple's raw `.ttml` source per track (lossless backstop). Only the word tier emits the `.ttml`. The `.ttml` is **pretty-printed** by default (v1.7.6, `prettyTtml` + `Pretty-print lyrics .ttml` toggle): a pure-string re-indenter. v1.7.7 made the structural detection **generic** (`classifyOpen` — an element is a structural BLOCK iff it has child elements and NO direct non-whitespace text; otherwise inline/verbatim), so the whole TTML tree (incl. nested `<metadata>`/`<iTunesMetadata>`) indents per XML standards at any depth. It reproduces every `<p>` line byte-for-byte (word spacing/timing untouched), with a normalize-and-compare integrity net that falls back to raw on any mismatch. No DOM round-trip (avoids namespace rewrites). **Word/syllable `<span>`s are NOT broken onto separate lines** — they're adjacent with no separating space, so indenting them would inject whitespace and split words ("Together"→"To geth er"); this is why `<p>` content stays on one line.
- `fetchLyricsTtml` reads `attributes.ttml || attributes.ttmlLocalizations` and requests `?extend=ttmlLocalizations` (some songs store TTML only there). `word=2 line=11` on Ne-Yo "Year of the Gentleman" appears correct — only 2 tracks have Apple "Sing" word data.

## Inline album-page badges/buttons don't place on some albums

`findTitleAnchor` originally matched only `h1/h2/[role=heading]`, but **Apple renders some album titles as a styled `span`/`div`**, so no anchor → BOTH `injectBadges` and `injectActions` bail (the on-demand panel still works, since it needs no anchor). v1.7.3 added a fallback: the most-specific (fewest-descendants) `<main>` element whose text starts with the title, plus a `console.warn('[ITAM] header UI: no title anchor … <main> headings: …')` diagnostic. `placeHeaderUI` re-injects on Apple's React re-render wipes, giving up only after 30s of never placing. If a user reports missing badges, ask for that console line.
