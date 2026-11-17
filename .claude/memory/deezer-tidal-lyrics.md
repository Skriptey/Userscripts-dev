# Deezer / Tidal lyrics + Deezer gw-light — research, plan and status

**Status (2026-11-17).** Deezer 1.1.0 (lyrics + gw-light) is **built and merged** (PR #119; issues #116,
#118 stay open until the owner browser-tests it). Tidal 1.1.0 is **built and parked** on the branch
`script/tidal/lyrics` (issue #117) until it is browser-tested. Nothing has ever run against live Deezer
or Tidal (their hosts are unreachable from the cloud sandbox) — the facts below are from open-source
code, an earlier live check in June 2026, or inference, and are marked as such.

**Owner decisions:** lyrics download **off by default**; Deezer logged-out lyrics is a **separate
off-by-default toggle** with a visible "unofficial, no guarantee" warning; gw-light **off by default**;
the Tidal `@run-at document-start` + `unsafeWindow` change was approved; the Tidal token capture is
installed **only when Download Lyrics is on** (reload to apply). Pandora port closed as not planned.

**Not built:** inline Deezer title badges (plan Q7).

**Opus review of the Tidal capture (all fixed on the parked branch):** capture only when lyrics are
on; non-string `fetch` inputs and re-opened XHRs could be mistaken for Tidal hosts; Firefox sandbox
needs `exportFunction`; `redirect: 'error'` on token-bearing requests. Still only plausible (not
fixed): the last Bearer seen may not be the login token; wrapped `fetch` no longer looks native; no `@noframes`.

**What the original plan below says to do next time it is useful:** copy ITAM's pieces unchanged and
change only the class prefix; keep one `gmRequest` (GM_xmlhttpRequest with real timeouts) and one
`fetchJson` (page fetch with abort); fetch tracks 4 at a time.

---

# Original plan: Deezer lyrics, Tidal lyrics, Deezer gw-light layer (epic #44, completes #50)

Planning only. Nothing in the repo was edited, committed or pushed.
Date: 2026-11-15. Scripts at planning time: `deezer.user.js` v1.0.2, `tidal.user.js` v1.0.2,
`ITAMenhancer.user.js` v1.7.11.

---

## 0. What was checked, and how sure we are

**I could not reach Deezer or Tidal from this session.** The sandbox's network proxy turned
away every Deezer and Tidal host (`api.deezer.com`, `www.deezer.com`, `auth.deezer.com`,
`pipe.deezer.com`, `api.tidal.com`, `tidal.com`, `listen.tidal.com`). So nothing below was
tested live today. Each fact is marked with where it came from:

- **[OSS]** = I read it in the source code of working open-source projects, fetched
  through raw.githubusercontent.com with a Chrome User-Agent. Where two or more separate
  projects agree, I say so.
- **[JUNE]** = it was checked live on 2026-06-17 and recorded in issues #47/#50 or in
  `.claude/memory/multi-service-port-analysis.md`.
- **[INFER]** = my best inference. It needs checking.
- **[BROWSER]** = can only be confirmed in a real browser, logged in (or logged out where
  that is the point of the test). The owner, or someone at the owner's machine, has to do it.

Sources read:

| Project                                                                 | File                                                  | Used for                                                                                                                                                                          |
| ----------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PerformanC/NodeLink                                                     | `src/lyrics/deezer.ts`                                | Deezer GraphQL query, anonymous login token, how word data is parsed                                                                                                              |
| f1nniboy/lrcmux                                                         | `internal/providers/deezer/{provider,parse,token}.go` | Deezer error types, anonymous login token, "words carry no spaces", fall back a level when the timing runs past the track                                                         |
| bertigert/Deezer-Lyrics-Sync (a userscript that runs on www.deezer.com) | `lyrics_sync.user.js`                                 | `login/renew` called with a **plain page `fetch` with `credentials:"include"`** from www.deezer.com; `pipe.deezer.com` called with a plain page fetch; real CORS response headers |
| bambanah/deemix                                                         | `packages/deezer-sdk/src/gw.ts`, `utils.ts`           | gw-light call shape, `checkForm` token, method names, `FILESIZE_*`, `SNG_CONTRIBUTORS`, `LYRICS_ID`, error/retry codes                                                            |
| EbbLabs/python-tidal                                                    | `tidalapi/media.py`                                   | v1 `tracks/{id}/lyrics` response fields                                                                                                                                           |
| CIoudGuy/tidalfast                                                      | `docs/_reference/tidal-api.md` §2.7                   | **Tidal's web player now reads lyrics from `openapi.tidal.com/v2`** (checked live 2026-11-02 by that project); the v1 path still works                                            |
| Inrixia/TidaLuna                                                        | `TidalApi/index.ts`                                   | v1 lyrics with `Authorization: Bearer` + `x-tidal-token`, 403/404 = none                                                                                                          |
| dremixam/LittoralPlayer                                                 | `auth/webviewToken.ts`                                | **Tidal now encrypts its login details in localStorage (AES-GCM, `AuthDB/<uuid>…` keys)**, so the token has to be captured from the player's own requests                         |
| tidal-music/tidal-sdk-ios                                               | `LyricsAPI.md`                                        | the official v2 `lyrics` resource (`text`, `lrcText`)                                                                                                                             |
| PEKKA1117/spotify-player-but-for-tidal                                  | `docs/specs/0021-lyrics.md`                           | v1 answers 404 for "no lyrics" (instrumentals)                                                                                                                                    |

---

## 1. Shared groundwork (used by both lyrics features)

### 1.1 Reuse ITAM's lyrics pieces by copying them

There is no build step, so shared code is **copied** into each script. To keep later
checks for drift simple, copy these **unchanged** from `scripts/ITAMenhancer/ITAMenhancer.user.js`
and change only the class-name prefix (`itam-` becomes `dze-` / `tde-`):

| ITAM piece                                                                | Notes                                                                                                                                                                                                          |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CRC_TABLE`, `crc32`, `buildStoreZip`                                     | The synchronous ZIP writer. **Do not use JSZip** (see `itam-zip-and-lyrics-fixes.md`). It has no dependencies, so it can't stall the way JSZip does under a strict page security policy.                       |
| `downloadBlob`                                                            | Deezer currently has an inline version inside `downloadCoverArt`. Pull it out.                                                                                                                                 |
| `secToLrc`, `lyricsToWordLrc`, `lyricsToLineLrc`, `lyricsToPlain`         | Turn the shared lyrics model into files. They work in seconds, so divide milliseconds by 1000 when building the model.                                                                                         |
| `lyricsFileStem`, `TIER_RANK`                                             | File names look like `<disc> - <NN> - <title>.<ext>`.                                                                                                                                                          |
| `runAction`, `ddControl` plus the `.itam-dd*` CSS (ITAM lines ~2041-2049) | The "Download Lyrics ▾" dropdown.                                                                                                                                                                              |
| The body of `downloadLyrics`                                              | Fetches tracks side by side, falls back word → line → static for each track, keeps one bad track from failing the rest, always ends with a toast, logs counts only, and zips anything with more than one file. |

**Shared model** (same as ITAM's, after parsing):
`{ wordTimed, lineTimed, lines: [{ begin, end, text, words: [{ begin, end, text }] }] }`
(times in seconds).

**One thing that differs from Apple: spaces between words.** Deezer's word entries
contain no spaces [OSS, lrcmux and NodeLink agree]. ITAM's `lyricsToWordLrc` sticks word
texts together with `join('')`. So the Deezer parser must **add a trailing space to every
word except the last in each line** (this is how lrcmux does it). Then ITAM's emitter can be
reused as it is, and the A2 line reads `[00:12.34]<00:12.34>Hello <00:12.80>world`.

> Side finding, not checked: ITAM's `parseLyricsTtml` keeps only the text inside each
> `<span>`, so any spaces Apple puts _between_ word spans are dropped. That might glue
> Apple words together in ITAM's word-by-word `.lrc`. Worth opening one real ITAM output
> file to check. This is outside this plan's scope.

### 1.2 Fix the timeouts that never fire (the known bug), in these two files

Every `GM_xmlhttpRequest` in the ports has an `ontimeout:` handler but no `timeout:` value,
so the handler can never run (HANDOFF §7.2). In Deezer and Tidal the only call affected is
`lookupMusicBrainzMbid`. Add `timeout: 15000` there. Make it its **own atomic commit** (it is
a separate issue). Also:

- **Every new network call uses a 15-second limit.** Plain `fetch` has no timeout option, so
  add one small helper to each script:
  `fetchJson(url, init, ms = 15000)`. It uses an `AbortController`, turns an abort into an
  `Error('timeout')` with `err.status = 'timeout'`, and puts the HTTP status on `err.status`.
- **Limit how many tracks are fetched at once.** ITAM fires every track at the same moment
  with `Promise.all`. For Deezer and Tidal, use a small pool of **4 at a time**. lrcmux notes
  that Deezer's network edge (Akamai) answers with 403/429 when it decides a caller is sending
  too much [OSS]. A 30-track album fired all at once is the riskiest case. Keep the results in
  track order.

### 1.3 Track ids in the model (needs doing in both scripts)

Neither `parseAlbum` keeps the track `id`. Lyrics are fetched per track id, so add `id: t.id`
to every track object (album and track pages) in both scripts. This is mechanical.

---

## 2. Feature 1: Deezer lyrics, word by word

### 2.1 Where the login token comes from

Lyrics come from Deezer's GraphQL endpoint (GraphQL: one URL that takes a query describing
what you want back). It needs a short-lived JWT (JSON Web Token, a signed login token) sent as
`Authorization: Bearer <jwt>`. Get the token in this order:

1. **Logged-in token:** `POST https://auth.deezer.com/login/renew?jo=p&rto=c&i=c`, using a
   **plain page `fetch`** with `credentials: 'include'` (so the browser sends the user's own
   Deezer cookies) and an empty body. The reply is JSON `{ jwt: "…" , … }`.
   [OSS: the bertigert userscript does exactly this from www.deezer.com; LyricsPlus uses the
   same URL.] This must be a page `fetch`, not `GM_xmlhttpRequest`: the house rule
   (multi-service memory) says GM_xhr can't be trusted to send first-party cookies.
2. **Anonymous token (fallback; needs the owner's OK, see Q1):**
   `GET https://auth.deezer.com/login/anonymous?jo=p&rto=c` (lrcmux adds `&i=c`). The reply is
   `{ jwt }`. [OSS: NodeLink and lrcmux both use **only** this token and still get
   word-by-word lyrics.] **[INFER]** So lyrics probably work even when logged out.
   **[BROWSER]** Confirm that, and confirm the page origin is allowed to call it (CORS, the
   browser rule on which sites may call which).

Keep the token **in memory only**. Never save it with `GM_setValue`. Never log it. Re-use it
for about 5 minutes (NodeLink's cache time). Throw it away early if Deezer says it has expired
(see 2.3).

### 2.2 The request

`POST https://pipe.deezer.com/api` using a page `fetch`, no cookies needed:

```
Headers: Authorization: Bearer <jwt>
         Content-Type: application/json
Body:    { "operationName": "GetLyrics",
           "variables": { "trackId": "<deezer track id as a STRING>" },
           "query": "query GetLyrics($trackId: String!) { track(trackId: $trackId) { id lyrics { id text copyright writers synchronizedLines { lrcTimestamp line milliseconds duration } synchronizedWordByWordLines { start end words { start end word } } } } }" }
```

[OSS: three separate projects send this same shape. NodeLink and bertigert use fragments,
which return the same data.] The track id is the same number the public API uses
(`/track/<id>`), so no extra lookup is needed. Keep the query string in one constant with a
comment, because Deezer may change its schema.

**CORS:** Deezer's own player calls `pipe.deezer.com` and `auth.deezer.com` from
`www.deezer.com`. A bertigert response shows
`access-control-allow-headers: x-deezer-user, x-ignore-service-worker, authorization, content-type, range`
and `allow-credentials: true` [OSS]. So a page `fetch` should pass. **No `@connect` lines are
needed.** Backup plan, only if a browser test shows CORS blocking:
`GM_xmlhttpRequest` with `@connect pipe.deezer.com` (and `auth.deezer.com` for the anonymous
call only).

### 2.3 What comes back

```
{ data: { track: { id, lyrics: null | {
    id, text, copyright, writers,
    synchronizedLines: null | [{ lrcTimestamp: "[00:12.34]", line, milliseconds, duration }],
    synchronizedWordByWordLines: null | [{ start, end, words: [{ start, end, word }] }]   // all times in ms
}}},
  errors?: [{ message, type?, extensions: { type } }] }
```

Error types [OSS, lrcmux]: `LyricsNotFoundError` and `TrackNotFoundError` both mean "no
lyrics" (not a failure). `JwtTokenExpiredError` and `JwtTokenInvalidError` mean: get a new
token once and retry once. Anything else is a real error. Read **both** `errors[].type` and
`errors[].extensions.type`, because bertigert reads the first and lrcmux the second. HTTP
403/429 means rate-limited or blocked: give up on that track and report it in the summary
toast.

### 2.4 Turning it into the shared model

- **Word tier:** from `synchronizedWordByWordLines`. Trim each word and drop empty ones. Add
  the trailing spaces (§1.1). A line starts at `words[0].start` and ends at the last word's
  `end`. If no words survive, skip the line.
- **Line tier:** from `synchronizedLines`, using `milliseconds` and `duration` (not
  `lrcTimestamp`, which is only for display). Drop empty lines.
- **Static tier:** `text`, split on `\r?\n`.
- **Sanity check (from lrcmux):** if the last timed line ends more than 2 seconds after the
  track's length (`duration` from the public API's track list, in seconds), treat that tier
  as unusable and drop one level. This needs `duration` kept in the track model, which is one
  more field in `parseAlbum`/`parseTrack`.
- **Fallback per track:** word → line → static, exactly as ITAM's `trackLyrics` does.
  Only one request per track is needed, because the single response carries all three tiers.

### 2.5 Output files

| Menu choice         | Files per track                                                                                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Word-by-Word Lyrics | `<stem>.lrc` (enhanced A2 LRC, which keeps per-word timing) plus, **if Q3 is answered yes**, `<stem>.json` holding the raw `synchronizedWordByWordLines` (the equivalent of ITAM's raw `.ttml` safety copy) |
| Line-by-Line Lyrics | `<stem>.lrc`                                                                                                                                                                                                |
| Static Lyrics       | `<stem>.txt`                                                                                                                                                                                                |

One file downloads directly. More than one becomes `<Artist> - <Album>_Lyrics_<tier>.zip`
via `buildStoreZip`.

### 2.6 Fitting it into `deezer.user.js`

- New **Section 3b, "Deezer lyrics (pipe.deezer.com GraphQL)"**, containing: `getLyricsJwt()`,
  `fetchDeezerLyrics(trackId)`, `parseDeezerLyrics(raw, durationSec)`, `trackLyrics(t, tier)`
  and `downloadLyrics(model, tier)`. Add a section banner and a JSDoc comment on each.
- New **Section 2b, "Files & ZIP"**: `downloadBlob`, `crc32`, `buildStoreZip`, `fetchJson`,
  plus a small `pool(items, 4, fn)` helper.
- UI: `lyricsControl(model, btnClass)`, built with `ddControl`. Add it to `injectHeaderUI`
  (as a chip) and to the panel's action row (as a button).
  **Which choices to show:** when the gw-light layer (Feature 3) is on and has
  `LYRICS_ID`s, show the button only if at least one track has a lyrics id [INFER that
  `LYRICS_ID` is 0 or missing when there are none]. Otherwise show all three choices and let
  the download skip tracks that have nothing (the same thing ITAM does when it has no flags).
- Header comment: replace the "SCOPE… planned follow-ups" paragraph with a "LYRICS — how it
  works" paragraph. It must say: where the token comes from, the request, what each tier
  means, that the token is kept in memory and never logged, that lyric text is never logged,
  and that Deezer's lyrics are licensed (LyricFind) so this is for personal use only.
- Footer of the panel: add "Lyrics © their owners, via Deezer, for personal use".

### 2.7 Menu toggles (live labels, using the existing `addCmd`/`toggle` code)

| Key               | Default               | Label                                              |
| ----------------- | --------------------- | -------------------------------------------------- |
| `downloadLyrics`  | on (see Q2)           | `Download Lyrics button: on/off`                   |
| `lyricsAnonymous` | on (only if Q1 = yes) | `Lyrics when logged out (anonymous token): on/off` |
| `lyricsRawJson`   | on (only if Q3 = yes) | `Word-by-Word also saves raw .json: on/off`        |

### 2.8 Header lines (@grant / @connect)

No changes. Page `fetch` is used, and `GM_addStyle` is already granted for the dropdown CSS.
(Only if the CORS backup plan is needed: add `@connect pipe.deezer.com` and
`@connect auth.deezer.com`.)

### 2.9 What can go wrong, and what the user sees

| Situation                                                       | What happens                                                                                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Logged out, and the anonymous token is off or fails             | Toast: "Log in to Deezer to download lyrics"                                                                                                    |
| The song has no lyrics (`LyricsNotFoundError` / `lyrics: null`) | Skipped; counted in the summary                                                                                                                 |
| Every track has none                                            | Toast: "No lyrics returned for this release (see console for status)"                                                                           |
| Token expired                                                   | Get a new token once, retry once, then mark that track failed                                                                                   |
| 403/429                                                         | Track failed. If any track got this, the toast adds "Deezer is rate-limiting — try again shortly"                                               |
| Timeout (15 s)                                                  | Track failed. Console line: `[Deezer] lyrics <id>: timeout`                                                                                     |
| Subscriber-only lyrics                                          | **[INFER]** Lyrics seem to be available to free and anonymous users (OSS evidence). If a browser test shows otherwise, the toast should say so. |
| Deezer changes the GraphQL schema                               | The query fails with a GraphQL validation error, shown in the toast as a real error. The fix is the one query constant.                         |

### 2.10 Security notes

- The token stays in memory and is only ever sent to `pipe.deezer.com`, which is written into
  the code as a fixed URL. Nothing about the user leaves for any other site.
- Logs show counts, sizes, ids and status codes. Never lyric text (copyright). Never the token.
- Lyric text only goes into files (a Blob). It is never put into the page. If a preview is
  ever added, use `textContent`, never `innerHTML`.
- **"Copy as JSON" must not include lyrics or tokens.** The lyrics are not stored on `model`.

---

## 3. Feature 2: Tidal lyrics, line by line

Tidal has **no word timing**, so only Line-by-Line and Static are offered, and Word-by-Word is
hidden [JUNE, #47].

### 3.1 Where the login token comes from: capture it, don't read it

Lyrics need the **user's own Tidal login token** (OAuth Bearer). The public `X-Tidal-Token`
the script uses today is refused for lyrics with 401 [JUNE, #47; OSS]. Tidal now **encrypts**
its stored login details in localStorage [OSS, LittoralPlayer], so the script cannot read the
token from storage. Instead, **watch the player's own requests and note the
`Authorization: Bearer …` header** it sends to Tidal. Spotify Enhancer already does exactly
this (`scripts/spotify-enhancer/spotify-enhancer.user.js`, `grabHeaders` + `hookTokens`).
Copy that pattern with three tightenings:

1. **Only capture from Tidal's own servers.** Note the header only when the request URL's
   host is `tidal.com` or ends in `.tidal.com`, so the script never picks up some other
   site's token.
2. Also handle `fetch(new Request(url, { headers }))`. Spotify's version reads
   `input.headers`, which already covers this. Keep that.
3. Also note `countryCode=XX` from the same request URLs. That gives the user's **real**
   storefront country, which is what lyrics availability depends on. Use it ahead of the
   `country` setting, and fall back to the setting when nothing has been seen yet.

Because the hook has to be in place **before** the player sends its first request:

- `@run-at document-start` (today it is `document-idle`) plus `@grant unsafeWindow`.
- Install the hook at the very top of the script. Start the existing bootstrap
  (`rebuildMenu`, `ensureLauncher`, `onRoute`, the history hooks and the polling timer) on
  `DOMContentLoaded`. This is the same as
  `if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();`
  in Spotify Enhancer.
- If no token has been seen by the time the user clicks, show the toast: "Log in to Tidal. If
  you are logged in, play or open anything once, then try again". The player keeps calling
  its API, so the next call fills the token in.

**[BROWSER]** Check the hook on Tampermonkey in both Chrome **and Firefox**. On Firefox, the
extension sandbox can stop the page from calling a function that was replaced from inside the
script (Firefox's "Xray" wrappers). Spotify and Qobuz already rely on this and work. Also
check Violentmonkey.

### 3.2 The request: newest endpoint first, the old one as a backup

**Primary** [OSS, tidalfast: what Tidal's own web player uses since about v2.47; checked live
2026-11-02]:

```
GET https://openapi.tidal.com/v2/tracks/{id}/relationships/lyrics?include=lyrics&countryCode={CC}
Headers: Authorization: Bearer <captured>
         Accept: application/vnd.api+json
→ { data: [{ id, type: "lyrics" }],
    included: [{ id, type: "lyrics", attributes: {
       text, lrcText, direction: "LEFT_TO_RIGHT"|"RIGHT_TO_LEFT",
       technicalStatus: "PENDING"|"PROCESSING"|"ERROR"|"OK",
       provider: { name: "MUSIXMATCH", source, commonTrackId, lyricsId } } }] }
```

`data: []` means the track has no lyrics. Treat 401/403 as "none for this account" (tidalfast
and TidaLuna both do).

**Backup** (still works, per tidalfast 2026-11-02; used by python-tidal and TidaLuna) [OSS]:

```
GET https://api.tidal.com/v1/tracks/{id}/lyrics?countryCode={CC}&deviceType=BROWSER
Headers: Authorization: Bearer <captured>
→ { trackId, lyricsProvider, providerCommontrackId, providerLyricsId,
    lyrics: "<plain text>", subtitles: "<LRC>", isRightToLeft }
```

404 means no lyrics (instrumentals) [OSS, PEKKA spec].

Use the backup only when the primary fails outright (network error, 5xx, or an answer that
can't be parsed). Don't use it on a clean "no lyrics" answer.

**CORS / transport:** Tidal's own player calls `openapi.tidal.com` from `tidal.com` with this
same header. So a page `fetch` must pass CORS. In June, `openapi.tidal.com` answered with
`ACAO: https://tidal.com` [JUNE]. `api.tidal.com/v1` allows any site (`ACAO *`) [JUNE], and the
script already sends a custom header there with fetch. **So no `@connect` is needed.** Backup
plan if a browser test shows a CORS block: `GM_xmlhttpRequest` plus `@connect openapi.tidal.com`
and `@connect api.tidal.com`, which works because the token travels in a header, not a cookie.

### 3.3 Parsing

- `lrcText` / `subtitles` → write a **small LRC parser** (ITAM has none, because Apple sends
  TTML). It must: read `[mm:ss.xx]` and `[mm:ss.xxx]` stamps; split lines carrying several
  stamps, like `[01:02.34][02:18.56]Hook`, into one entry per stamp; skip tag lines like
  `[ar:…]`; **sort by time**, because lines don't always arrive in order [OSS, tidalfast]; and
  keep blank timed lines (they mark instrumental gaps). The result is the shared model with
  `lineTimed: true`. Then write it back out with ITAM's `lyricsToLineLrc`. Writing it back out
  tidies the format (v2's `lrcText` has no space after the stamp and has blank lines between
  verses).
- `text` / `lyrics` → static tier.
- `technicalStatus` other than `OK` → treat as no lyrics. Log the status only.
- Right-to-left text: LRC has no way to mark direction, so save the text as Tidal gives it.
  Mention this in the FAQ.

### 3.4 Fitting it into `tidal.user.js`

- New **Section 0, "Token capture (document-start)"** at the top. Banner + JSDoc explaining
  why the token has to be captured and can't be read from storage.
- The same "Files & ZIP" helpers and lyrics section as Deezer (§1.1/§2.6), with an
  LRC-to-model parser in place of the GraphQL parser, and only `line`/`static` in
  `lyricsControl`.
- The track model needs `id` (§1.3). The public `X-Tidal-Token` catalog path stays exactly as
  it is. Lyrics are the **only** thing that uses the captured token, so logged-out users lose
  nothing they have today.
- Header comment: add a "LYRICS (logged-in subscribers only)" paragraph. Change the
  "logged-in/account data is out of scope" sentence, because lyrics are now the one thing that
  uses the session. Explain the document-start + unsafeWindow change and why it was needed.

### 3.5 Menu toggles

| Key              | Default     | Label                            |
| ---------------- | ----------- | -------------------------------- |
| `downloadLyrics` | on (see Q2) | `Download Lyrics button: on/off` |

(One feature, one toggle. Word-by-Word doesn't exist on Tidal, so there's nothing more to
switch.)

### 3.6 Header lines

- `@run-at document-idle` → `document-start`
- `+ @grant unsafeWindow`
- `@connect`: no change (backup plan: `openapi.tidal.com`, `api.tidal.com`).
- Tidy-up while here: `// @connect        musicbrainz.org` has an extra space. Make it match
  the other lines.

### 3.7 What can go wrong

| Situation                                                               | What happens                                                                                                                                   |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| No token captured (logged out, or the player hasn't called its API yet) | Toast as in §3.1. Hide the button? See Q6.                                                                                                     |
| 401/403 on every track                                                  | Toast: "Tidal didn't allow lyrics for this account (a paid subscription is needed)"                                                            |
| 401 after it worked earlier                                             | The token expired. Clear the captured token. Toast: "Tidal session refreshed. Try again in a moment" (the player's next call brings a new one) |
| `data: []` or 404                                                       | No lyrics. Skipped and counted                                                                                                                 |
| 429                                                                     | Track failed. The toast says "rate-limited"                                                                                                    |
| Timeout (15 s)                                                          | Track failed. Console line with the status                                                                                                     |
| Wrong storefront                                                        | Avoided by taking `countryCode` from the player's own requests                                                                                 |

### 3.8 Security notes

- The captured token is **kept in memory only**. Never saved, never logged, never shown, never
  in "Copy as JSON". It is only ever sent to the two fixed Tidal URLs.
- The capture code only **reads** headers. Every wrapped function passes the call straight
  through unchanged, wrapped in try/catch so it can never break the player. A guard flag
  (`__tde`) stops it from wrapping twice, the same way ITAM does.
- Only read Tidal hosts' headers (§3.1, point 1).
- Lyric text never goes into the page or the logs (as for Deezer).

---

## 4. Feature 3: Deezer gw-light extra-data layer (opt-in; finishes #50)

"gw-light" is Deezer's internal website API (`/ajax/gw-light.php`). It adds two things the
public API lacks: **lossless (FLAC) flags** and **full songwriting/production credits**. It
only uses the user's own logged-in session, and it is **off by default**.

### 4.1 Token and transport

All requests are same-origin `POST https://www.deezer.com/ajax/gw-light.php?...`, sent as a
**page `fetch` with `credentials: 'same-origin'`** (the user's cookies travel automatically).
They must not go through GM_xhr, because they depend on cookies.

1. `?method=deezer.getUserData&input=3&api_version=1.0&api_token=null`, body `{}`. The reply
   has `results.checkForm`, which is the CSRF token (a token proving the request came from the
   site itself), and `results.USER.USER_ID` (0 = logged out). [JUNE: checkForm is returned
   even when logged out. OSS: deemix.]
2. Every later call: `?method=<m>&input=3&api_version=1.0&api_token=<checkForm>`, with a JSON
   body. The reply looks like `{ error: [] | {…}, results: {…} }`. If `error` is
   `{"GATEWAY_ERROR":"invalid api token"}` or `{"VALID_TOKEN_REQUIRED":"Invalid CSRF token"}`,
   get a fresh `checkForm` **once** and retry once [OSS, deemix].
3. **Only read-only methods, from a fixed list**:
   `const GW_METHODS = new Set(['deezer.getUserData', 'song.getListByAlbum', 'song.getData'])`.
   The wrapper refuses any other method. That way a later edit can't accidentally make a call
   that changes something on the user's account.

Calls per page:

- Album: `song.getListByAlbum` with `{ ALB_ID: "<id>", nb: -1 }` → `results.data[]`, one entry
  per song [OSS, deemix]. **One call** for the whole album.
- Track: `song.getData` with `{ SNG_ID: "<id>" }` → one song [OSS, deemix].

### 4.2 Which fields to use (keep only these)

| Field                                                                          | Use                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SNG_ID`                                                                       | Matches to `model.tracks[].id`                                                                                                                                                                                                                                            |
| `FILESIZE_FLAC`, `FILESIZE_MP3_320`, `FILESIZE_MP3_128`, `FILESIZE_MP4_RA1..3` | Format badges. Above zero = that format is available. These are strings, so use `Number(x) > 0`.                                                                                                                                                                          |
| `SNG_CONTRIBUTORS`                                                             | Structured credits `{ role: [names…] }`, e.g. `main_artist`, `author`, `composer`, `producer`, `music publisher` [JUNE #50; OSS deemix keeps it as is]. Map role keys to readable labels ("Main artist", "Lyricist" for `author`, …). Show any unknown key as Title Case. |
| `LYRICS_ID`                                                                    | Lyrics gating for Feature 1 (§2.6) [INFER: 0 or missing = no lyrics]                                                                                                                                                                                                      |

**Must never be copied into the model, logged or exported:** `TRACK_TOKEN`, `MD5_ORIGIN`,
`MEDIA*`, `RIGHTS`, any `*_TOKEN*`, and anything from `USER` apart from `USER_ID === 0`. The
house rule (metadata only, never anything to do with streaming) applies here. Build the model
by **picking fields from a fixed list**, not by copying the object and deleting things.

### 4.3 Badges and display

- Album badges = the formats **any** track has. Per-track badges go in a new "Quality" column
  in the panel's track table. When one track differs from the album, that difference shows in
  the column (same idea as ITAM's per-track formats).
- Labels: "Lossless (FLAC)" (highlight colour), "MP3 320", "MP3 128", "360 Reality Audio" (for
  MP4_RA*; **[INFER]** Deezer may have retired 360 RA, so show it only when the value is above
  zero).
- **If every FILESIZE value is 0** [JUNE #50 says premium sizes read 0 on a free or logged-out
  session]: don't show a misleading "MP3 only". See Q5. Suggested default: one muted badge,
  "Quality: log in to see", or nothing at all.
- Credits: when `gwCredits` is on and the data arrived, **replace** the public "Contributors"
  block with an album-wide "Credits" block (role → names, merged across tracks, no
  duplicates), plus a per-track credits view (a "Credits" link in each row that expands, built
  with `textContent`). If gw-light fails, quietly fall back to the public contributors.

### 4.4 Fitting it into `deezer.user.js`

- New **Section 3c, "Deezer gw-light (internal, opt-in)"**: `gwCall(method, args)`,
  `fetchGwAlbum(id)`, `fetchGwTrack(id)`, `mergeGw(model, songs)`.
- `fetchEntity` gets the public model first (unchanged), then, **only if `gwEnrich` is on**,
  tries gw-light inside try/catch and merges the result. A gw-light failure must never stop the
  public data from showing. Cache the merged model in `entityCache` as now. When `gwEnrich` is
  switched, clear the cache.
- All gw-light fetches use the 15-second `fetchJson` (§1.2).
- Header comment: replace the "planned follow-ups" text with a "LAYER 2 — gw-light" paragraph.
  It must say: it's internal and undocumented, so it may break without warning; it is opt-in;
  it only uses the user's own session; it only reads; and it never touches streaming data.
  Update the `@description`.

### 4.5 Menu toggles

| Key          | Default                                      | Label                                                                                |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `gwEnrich`   | **off** (opt-in, as #50 specified)           | `Deezer internal data (gw-light, needs login): on/off`                               |
| `gwLossless` | on (only takes effect when `gwEnrich` is on) | `Lossless / quality badges: on/off`                                                  |
| `gwCredits`  | on (only takes effect when `gwEnrich` is on) | `Full credits (songwriters, producers): on/off`                                      |
| `autoBadges` | on                                           | `Inline quality badges near the title: on/off` (only if inline badges are built, Q7) |

The sub-toggle labels should show "(needs gw-light)" while `gwEnrich` is off, so it's clear
why they do nothing. The menu is rebuilt live anyway.

### 4.6 Header lines

None. Same-origin `fetch`, no `@connect`, no new `@grant`.

### 4.7 What can go wrong

| Situation                 | What happens                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logged out (`USER_ID 0`)  | `checkForm` still comes back. Song data may come back too, but sizes read 0 (Q5). Credits **[INFER]** are probably still there. **[BROWSER]** Check. |
| Free account              | Same as logged out for quality. Credits should be fine.                                                                                              |
| Method renamed or removed | `error` is filled in, so log the error **key** only and drop back to the public data                                                                 |
| CSRF loop                 | Only one retry, then give up                                                                                                                         |
| HTTP 403                  | Give up for this page. Public data stays                                                                                                             |

### 4.8 Security notes

The fixed list of allowed methods (§4.1). Picking fields from a fixed list (§4.2). `checkForm`
in memory only. No cross-site calls. Never log `results`. The "Copy as JSON" export only ever
contains the trimmed model.

---

## 5. Version bumps

The house rule is one PR per set of related changes, with `@version` bumped **once** to the
final value.

| Script | Now   | After     | Why                                                                   |
| ------ | ----- | --------- | --------------------------------------------------------------------- |
| deezer | 1.0.2 | **1.1.0** | Two new features (lyrics + gw-light) and the timeout fix, in one bump |
| tidal  | 1.0.2 | **1.1.0** | New feature (lyrics), document-start + unsafeWindow, timeout fix      |

If the owner wants the timeout fix shipped earlier on its own, it would be 1.0.3 for each,
then 1.1.0.

---

## 6. Documentation changes (same commits as the code)

**`scripts/deezer/README.md`**

- "What it does": add Download Lyrics (word/line/static, ZIP for albums, file names, personal
  use) and the gw-light layer (opt-in, what it adds, needs login).
- "Settings": the six new toggles from §2.7 and §4.5.
- "Scope / roadmap": remove both "planned follow-ups". Keep a note on what still isn't done.
- "How it works": token from `login/renew` (or anonymous), `pipe.deezer.com` GetLyrics,
  gw-light `checkForm` + methods.
- "Security & permissions": tokens kept in memory only; the fixed lists of methods and fields;
  no new permissions; lyrics are licensed (LyricFind).
- Troubleshooting: rate limiting, "No lyrics returned", gw-light giving zeros when logged out.

**`scripts/tidal/README.md`**

- "What it does": Download Lyrics (line/static only, logged-in subscribers).
- "Settings": `downloadLyrics`.
- "How it works": token capture, v2 then v1, country from the player.
- "Security & permissions": `unsafeWindow` + document-start and why; only Tidal hosts' headers
  are read; the token is never stored.
- Troubleshooting: "play something once", the 401 subscription message, RTL text.

**`docs/wiki/Deezer-Enhancer.md` / `Tidal-Enhancer.md`**: the same feature/settings/roadmap
changes in user language. Remove the "planned follow-ups" lines. `Home.md` and `_Sidebar.md`
only need changes if a one-line feature summary there mentions lyrics (check; no new pages).

**`docs/wiki/FAQ.md`**

- Deezer: change "Why no audio-quality badges or lyrics…?" into "How do I get lyrics / quality
  badges?". New: "Do I need to be logged in for Deezer lyrics?" (depends on Q1). "Is the word
  timing kept?" (yes, A2 LRC). "What is the gw-light option and is it safe?". "Why does the
  quality badge say log in?". Change "Are the contributors the same as songwriter credits?"
  (yes, with gw-light credits on).
- Tidal: change "Do I need to log into Tidal?" (no for everything **except** lyrics). New:
  "Why no word-by-word on Tidal?". "Lyrics button says log in / play something". "Right-to-left
  lyrics".
- General: "Lyrics are licensed. Personal use only."

**`.claude/` / `.OpenAI/` / `HANDOFF.md`**: add a memory file
`deezer-tidal-lyrics-mechanism.md`. It should hold the endpoints, token sources, error types,
the "Deezer words have no spaces" gotcha, and "Tidal encrypts localStorage, so capture the
header". Add pointers in `MEMORY.md` and `.OpenAI/MEMORY.md`. Update
`multi-service-port-analysis.md` §Lyrics: Tidal's player now uses openapi v2; the Deezer
anonymous token works. Update the HANDOFF queue.

**Issues:** open three issues, each linked to epic #44: "Deezer: word-by-word lyrics" (label
`deezer`), "Tidal: line-synced lyrics" (label `tidal`), and "Deezer: gw-light enrichment
layer (completes #50)" (label `deezer`). Also one issue for the timeout fix, if HANDOFF §7.2
doesn't already have one. Write the bodies with `--body-file`. The PR gets the `deezer` and
`tidal` labels and closes all of them.

---

## 7. Test plan

### 7.1 Offline (no browser; can run in a cloud session)

1. `npm run check` (lint + Prettier + metadata). It must pass with the new header lines.
2. **Emitter tests with made-up lyrics** (never real ones, for copyright). These are small
   Node scripts in the scratchpad that load the pure functions by copying them in, since the
   repo has no test framework (see Q10):
   - Deezer word JSON → model → A2 LRC. Check the spaces between words, the
     `[mm:ss.xx]<mm:ss.xx>` format, empty-word removal, and the drop to line timing when the
     timing runs past the track length.
   - Deezer line JSON → LRC, and text → TXT.
   - LRC parser: unsorted lines, several stamps on one line, `[mm:ss.xxx]`, `[ar:]` tags,
     blank timed lines, CRLF line endings.
   - Tidal v2 sample (`data: []`, `technicalStatus: PROCESSING`, normal) and v1 sample (404
     body, normal).
   - The token-expired retry logic, using a fake `fetch`.
   - gw-light: picking from the field list removes `TRACK_TOKEN`/`MD5_ORIGIN`; FILESIZE
     strings turn into badges; the all-zero case; `SNG_CONTRIBUTORS` role merging; a call to a
     method not on the list throws.
3. `buildStoreZip` output → `unzip -t` (the same check ITAM used).
4. Check by reading the code that every new network call goes through `fetchJson`, so it
   always has a timeout (`grep -n "fetch(" ` should show only the helper and the existing
   cover-art/public-API calls).

### 7.2 Only in a browser (owner's machine)

**Deezer** (Chrome + Tampermonkey; repeat the key steps on Firefox):

1. Logged in: on an album with known synced lyrics, Word-by-Word gives a ZIP, and the `.lrc`
   files carry `<…>` word stamps. Line and Static work. The console shows a
   `word=N line=M static=K` tally.
2. Logged out: does the anonymous token give lyrics (Q1)? Does CORS allow
   `auth.deezer.com/login/anonymous` from the page?
3. An instrumental or no-lyrics album gives the right toast.
4. A large album (30+ tracks): no 403/429 with the pool of 4.
5. Leave the tab open for more than 10 minutes, then download again: the expired token is
   replaced quietly.
6. gw-light on: a HiFi/Premium account shows FLAC badges; a free or logged-out account shows
   what (Q5)? Do credits show when logged out? Is `LYRICS_ID` filled in, and does it gate the
   button correctly?
7. gw-light off: there are no `gw-light.php` calls by the script in DevTools → Network.
8. DevTools → Network: no token or lyric text appears in any request to a non-Deezer host. The
   console has no lyric text and no token.

**Tidal** (Chrome **and Firefox** with Tampermonkey; Violentmonkey once):

1. The hook installs at document-start, the player still loads and plays normally, and there
   are no console errors from the wrapper.
2. Logged-in subscriber: Line-by-Line gives a ZIP of sorted LRC files, and Static gives TXT.
   Confirm v2 is what gets used (Network tab), and force v1 once (block openapi in DevTools)
   to check the backup.
3. Logged out: the button hides or the toast appears (Q6), and catalog features are unchanged.
4. Different storefront: the captured `countryCode` is the one used.
5. A right-to-left album (Arabic or Hebrew) saves readable text.
6. Navigating around the SPA (the single-page app, which changes pages without reloading)
   doesn't wrap fetch twice.

---

## 8. Suggested build order and who does what

All of it goes on **one working branch** (current-cycle rule), with atomic commits and one PR
into `alpha` at the end. Suggested branch name: `script/deezer-tidal/lyrics`, or the cycle's
single branch from HANDOFF §1.

| #   | Commit                                                                                                       | Model                                                    | Why that model                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Deezer + Tidal: add `timeout: 15000` to the MusicBrainz GM_xhr (two small commits, one issue)                | **Haiku**                                                | A one-line change, done twice                                                                                                                                                                                                  |
| 2   | Deezer: add track `id` + `duration`; copy the ZIP/blob/CRC/dropdown helpers + CSS, plus `fetchJson` + `pool` | **Haiku** (copying) + Sonnet for `fetchJson`/`pool`      | Mostly copying and pasting                                                                                                                                                                                                     |
| 3   | Deezer: lyrics (token, GraphQL, parser, downloadLyrics, UI, toggles, header comment, docs)                   | **Sonnet**                                               | Normal logic with some fiddly edge cases                                                                                                                                                                                       |
| 4   | Deezer: gw-light layer (gwCall + method list + field list + merge + badges + credits + toggles + docs)       | **Sonnet**                                               | Logic plus data-shape mapping. Touches `fetchEntity`, so it comes after #3 to avoid clashes                                                                                                                                    |
| 5   | Deezer: lyrics gating via `LYRICS_ID` (a small follow-on joining #3 and #4)                                  | **Haiku/Sonnet**                                         | Small                                                                                                                                                                                                                          |
| 6   | Tidal: token-capture hook + document-start bootstrap restructure                                             | **Sonnet**, then an **Opus review** of just this diff    | Code that runs before the page loads and wraps the page's own `fetch`. A mistake here can break the whole player, and Firefox's sandbox adds subtle traps. The only part where Opus earns its cost (review only, not building) |
| 7   | Tidal: copy the helpers (from commit 2, now proven) + LRC parser + v2/v1 lyrics + UI + toggle + docs         | **Sonnet** (parser + client), **Haiku** (copying + docs) |                                                                                                                                                                                                                                |
| 8   | Docs sweep: FAQ/wiki/READMEs/memory/HANDOFF, bump both to 1.1.0, `npm run check`                             | **Haiku**                                                | Text work                                                                                                                                                                                                                      |
| 9   | Cross-AI review (Codex), fix, repeat until clean                                                             | owner's machine                                          | Can't run from a cloud session. Record it as **still owed** if it can't be done                                                                                                                                                |

Why this order: Deezer first, because it exercises the **whole** lyrics pipeline (all three
tiers) with the simplest way of getting a token. gw-light comes next while that same file is
fresh, and it gives lyrics gating for free. Tidal goes last: it reuses helpers already proven
on Deezer, and its hard part (capturing the token) stands on its own and is easy to review in
isolation.

No part strictly _needs_ Opus to build. The Tidal hook (commit 6) is the one place I'd spend
an Opus review.

---

## 9. Questions for the owner (please answer before building; everything else can go ahead)

1. **Deezer lyrics when logged out?** Deezer gives anonymous login tokens, and two open-source
   tools get full word-by-word lyrics with them. Allow it (a fallback with its own toggle,
   default on), or require being logged in? (It's licensed content either way.)
2. **Should lyrics download be on or off by default?** ITAM has it **on**. The earlier
   research note said "personal-use opt-in". I suggest **on**, to match ITAM.
3. **For Deezer Word-by-Word, also save a raw safety copy?** ITAM saves Apple's raw `.ttml`
   next to the `.lrc`. For Deezer, the equivalent is the raw word-timing **`.json`**. Or we
   could build a `.ttml` from it, which is more work. Or save nothing extra. I suggest `.json`
   with a toggle, default on.
4. **gw-light defaults:** master switch **off** (opt-in, as #50 said), sub-features on once it
   is enabled. OK?
5. **Quality badge when Deezer reports all zeros** (logged out or free): hide it, or show a
   muted "log in to see quality"? I suggest the muted badge.
6. **Tidal, no session captured yet:** hide the lyrics button, or show it and explain with a
   toast when clicked? (Hiding can look like "broken" if the token just hasn't been captured
   yet.) I suggest showing it, with a clear toast.
7. **Inline quality badges on Deezer** (next to the title, like Tidal), or the panel only?
   Inline means one more toggle and more fragile placement on the page.
8. **Tidal moves to document-start + `unsafeWindow`.** This is needed to see the player's
   token. Spotify and Qobuz already work this way. OK?
9. **Add LRC header tags** (`[ar:]`, `[ti:]`, `[al:]`, `[length:]`) to the files? ITAM
   doesn't. I suggest no, to keep them matching.
10. **Commit the offline tests?** The repo has no test framework. I can keep them as scratch
    scripts, or add a small dependency-free `tools/test-lyrics.mjs` run by `npm run check`.
    The second is better long-term, but it means copying the functions into the test or a
    tiny shared file.
11. **Codex review** has to run from the owner's machine (the cloud can't reach it). Do it
    after the PR is drafted?
12. (Side finding) **ITAM word spacing:** may be worth a quick look at whether ITAM's
    word-by-word `.lrc` glues Apple words together (§1.1 note).
