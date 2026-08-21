# Harmony/MusicBrainz GTIN normalisation (barcode bug fix)

Read before touching `buildHarmonyUrl`, `lookupMusicBrainzMbid`, or barcode/UPC
handling in any of the six Harmony-linked scripts.

## The bug

User-reported (screenshot confirmed), from **Discogs Enhancer**'s "Harmony ↗"
button: Harmony rendered `GTIN '4 943674 060023' contains invalid non-numeric
characters`.

**Root cause:** Discogs' public API returns barcodes in `identifiers[]` **exactly
as printed on the release** — human-formatted, e.g. `4 943674 060023`,
`7 24385 12332 1`, `5-099920-573621`, `CDP 7 46001 2` (a catalogue number, not a
barcode), or placeholder text like `none`. `discogs-enhancer.user.js` read this
verbatim:

```js
const barcode = (ids.find((i) => i.type === 'Barcode') || {}).value || '';
```

and passed it straight into two machine consumers that both require a bare digit
string:

1. **Harmony's `?gtin=` query param.** Verified directly from Harmony's own
   source (kellnerd/harmony, `utils/gtin.ts` + `server/state.ts`, fetched
   2026-08-21): the param is read as `.trim()`'d only — Harmony strips **nothing**
   else — then validated by `ensureValidGTIN`, which rejects in order: (a)
   non-`/^\d+$/` strings → "contains invalid non-numeric characters" (the reported
   error), (b) lengths outside `{8, 12, 13, 14}` → "has an invalid length", (c) a
   failing mod-10 checksum → "Checksum of GTIN '…' is invalid". An empty/absent
   `gtin=` is harmless (validation only runs when the param is truthy after trim).
2. **MusicBrainz's Lucene `barcode:` search**, used by the MagicISRC flow:
   `query=barcode:${encodeURIComponent(upc)}`. A spaced barcode produces
   `barcode:4%20943674%20060023`, which Lucene tokenises on the internal spaces —
   it will not match the release even though MusicBrainz itself stores the correct
   barcode.

The same unnormalised value is the **single shared source** for both consumers in
all six scripts — one bug, two breakages.

## Which scripts carry the bug/fix

All six scripts link to Harmony and share a **byte-identical** `buildHarmonyUrl`
helper (ITAM's first param is named `appleUrl`, everyone else `url`) with no
normalisation prior to this fix:

- `scripts/discogs-enhancer/discogs-enhancer.user.js` — 1.0.1 → **1.0.2**
  (the actual observed bug: Discogs stores human-formatted barcodes)
- `scripts/deezer/deezer.user.js` — 1.0.1 → **1.0.2** (defensive; provider API
  is usually clean)
- `scripts/qobuz/qobuz.user.js` — 1.0.1 → **1.0.2** (defensive)
- `scripts/spotify-enhancer/spotify-enhancer.user.js` — 1.0.1 → **1.0.2** (defensive)
- `scripts/tidal/tidal.user.js` — 1.0.1 → **1.0.2** (defensive)
- `scripts/ITAMenhancer/ITAMenhancer.user.js` — 1.7.10 → **1.7.11** (defensive;
  amp-api's `upc` is usually clean)

There is no shared runtime library in this repo (Option-1 architecture — plain JS,
no build step), so the helper is duplicated verbatim in all six files by design.

## The `normaliseGtin(value)` contract

Added to each file (own copy, same JSDoc, same logic) right before
`buildHarmonyUrl` (or, in ITAMenhancer's case with no `--- Harmony ---` banner,
right before `buildHarmonyUrl`'s own JSDoc):

1. **Fullwidth-digit mapping first** (U+FF10–U+FF19 → ASCII, seen on Japanese
   Discogs entries) — done _before_ stripping so digits aren't silently dropped.
2. **Strip every non-ASCII-digit character** — spaces, hyphens, dots, NBSP
   (U+00A0), narrow NBSP (U+202F), figure space (U+2007), tabs, scanner arrows,
   everything. (Implementations also added a `\p{Nd}` guard: if any _other_
   Unicode decimal-digit family survives the fullwidth mapping, bail to `''`
   rather than risk silently producing a wrong-but-valid-length code.)
3. **Length-gate to `{8, 12, 13, 14}`** (EAN-8 / UPC-A / EAN-13 / GTIN-14).
   Anything else (a 7-digit catalogue number, `none` → 0 digits, two barcodes
   mashed into one field → 26 digits) returns `''` — send nothing rather than
   junk. Chosen deliberately: Harmony hard-errors on any length outside this set,
   so passing an ungated digit string would just move the user-visible error from
   "non-numeric" to "invalid length"; sending nothing degrades gracefully
   (Harmony still does the URL-based lookup; MusicBrainz lookup short-circuits to
   `null`, which callers already render as "no MusicBrainz release for this
   barcode").

**Never validates the checksum** — a mistyped source barcode with a valid length
reaches Harmony verbatim, so the user sees Harmony's own precise "Checksum of GTIN
'…' is invalid" feedback rather than a silent no-op.

**Leading zeros preserved** — string ops only, never `Number()` (an 11-digit
value with a lost leading zero would fail the length gate).

**Applied only at machine-consumer boundaries** — `buildHarmonyUrl`'s
`p.set('gtin', ...)` and the first two lines of `lookupMusicBrainzMbid` (which now
normalises `upc`/`barcode` and short-circuits to `Promise.resolve(null)` if empty).
The `submitToMagicIsrc` no-barcode guard also now tests
`normaliseGtin(model.upc)` (or `model.barcode` for Discogs) so placeholder values
like `'none'` get the accurate "no barcode" toast immediately instead of a doomed
network round-trip.

**Deliberately NOT applied** to the panel display (`fact('Barcode', ...)`), the
"Copy barcode" button, or the JSON export in any of the six scripts — those keep
the source service's raw formatting (fidelity to what the page/API shows; the
Discogs page in particular should not visibly diverge from what the script
displays).

## Known trade-off (accepted)

The uniform `{8, 12, 13, 14}` length gate also governs the MusicBrainz path, even
though MusicBrainz's own `barcode:` field has no length restriction. A clean but
non-GTIN-length numeric barcode that MusicBrainz could theoretically match today
is no longer queried. Accepted for a single, simple, shared contract across six
concurrently-edited files rather than a per-consumer gate.

## Known limitation (out of scope)

MusicBrainz stores barcodes as entered, so a release stored there as a
zero-padded EAN-13 won't match a query for the UPC-12 form (or vice versa).
Querying both forms would be a future enhancement.

## No menu toggle added

This is bug-fix plumbing inside the existing toggled features (`harmonyLookup`,
`showBarcodeIsrc`/`showBarcodeIsrcId`, etc.) — not a new feature. It adds no UI,
no network call, and no data flow of its own; it corrects how the existing
Harmony/MagicISRC features construct their outbound URLs. See the repo's
"every feature must be user-toggleable" standing task in `.claude/CLAUDE.md` —
correctness plumbing has never carried its own menu entry in this repo.
