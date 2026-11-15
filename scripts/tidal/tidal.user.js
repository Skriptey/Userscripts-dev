// ==UserScript==
// @name          Tidal Enhancer
// @namespace     https://github.com/Skriptey/Userscripts
// @version       1.1.0
// @description   Tidal Enhancer — on listen.tidal.com / tidal.com album & track pages, surfaces audio quality (Lossless / Hi-Res / Dolby Atmos / 360), the barcode (UPC) and per-track ISRCs with one-click copy and a MagicISRC link, plus full credits, a Harmony cross-service lookup, and high-resolution cover-art download and (opt-in, for logged-in subscribers) line-synced / plain lyrics download. A Tidal-flavoured sibling of ITAM Enhancer.
// @author        Skriptey
// @license       GPL-3.0-or-later
// @match         https://listen.tidal.com/*
// @match         https://tidal.com/*
// @run-at        document-start
// @grant         unsafeWindow
// @grant         GM_xmlhttpRequest
// @grant         GM_addStyle
// @grant         GM_setClipboard
// @grant         GM_registerMenuCommand
// @grant         GM_unregisterMenuCommand
// @grant         GM_getValue
// @grant         GM_setValue
// @grant         GM_notification
// @grant         GM_info
// @connect       musicbrainz.org
// @icon          https://tidal.com/favicon.ico
// @homepageURL   https://github.com/Skriptey/Userscripts/tree/main/scripts/tidal
// @supportURL    https://github.com/Skriptey/Userscripts/issues
// @downloadURL   https://skriptey.github.io/Userscripts/tidal/tidal.user.js
// @updateURL     https://skriptey.github.io/Userscripts/tidal/tidal.user.js
// ==/UserScript==

// SPDX-License-Identifier: GPL-3.0-or-later
//
// ATTRIBUTION / PRIOR ART
// -----------------------
// Original implementation, except that the file/ZIP/LRC writers and the lyrics
// download dropdown are copied from this repo's own ITAM Enhancer (Apple Music), same
// licence (via the Deezer Enhancer copy). It's the Tidal sibling of ITAM Enhancer and
// reuses the same techniques: a body-mounted panel, the MagicISRC-via-MusicBrainz-
// barcode flow, and the Harmony handoff. The session-capture idea follows Spotify
// Enhancer's token hook, tightened (host allow-list, read-only, memory only).
//
// ===========================================================================
//  Tidal Enhancer — how it works (verified live against api.tidal.com 2026-06-17)
// ===========================================================================
//
//  Tidal's web player reads catalog data from api.tidal.com/v1. That API is
//  CORS-open (Access-Control-Allow-Origin: *), so a userscript can call it with a
//  plain fetch() — no GM_xmlhttpRequest, no @connect. It accepts a public,
//  login-free "app token" via the `X-Tidal-Token` header for catalog reads
//  (quality, UPC, ISRC, credits, cover) — which is all the catalog features need. (If
//  Tidal rotates the token, the fix is the TOKEN constant below.) The user's own
//  login session is used for ONE thing only: lyrics (see SESSION CAPTURE below).
//
//    • DATA — GET /v1/albums/<id>?countryCode=<cc>, /v1/albums/<id>/tracks,
//      /v1/albums/<id>/items/credits (and /v1/tracks/<id> for track pages). Fields:
//      `audioQuality` + `mediaMetadata.tags` + `audioModes` (quality/format), `upc`
//      (barcode), per-track `isrc`, `copyright`, `releaseDate`, `cover` (a UUID →
//      resources.tidal.com image path), and per-item `credits[].contributors`.
//    • COVER — resources.tidal.com/images/<uuid-with-/-instead-of->/1280x1280.jpg
//      (also CORS-open), downloaded straight to disk.
//    • MagicISRC — like ITAM, MagicISRC keys to a MusicBrainz release MBID, so on an
//      explicit click we resolve it from the album's barcode via the MusicBrainz web
//      service (GM_xmlhttpRequest + the required descriptive User-Agent; the one
//      cross-origin call, hence @connect musicbrainz.org), then open MagicISRC. The
//      barcode is normalised to a bare digit string first (normaliseGtin) — a
//      human-formatted value would tokenise MusicBrainz's Lucene `barcode:` query
//      and never match; Tidal's `upc` is usually clean digits already, so this is
//      defensive, matching the same helper in this repo's other Harmony-linked
//      scripts (Discogs Enhancer needs it for real — Discogs stores barcodes
//      exactly as printed on the release).
//    • Harmony — opens a Harmony cross-service lookup for the Tidal album URL + UPC,
//      the UPC likewise normalised first (Harmony hard-errors on a GTIN containing
//      anything but digits).
//
//  SESSION CAPTURE (Section 0) — why the script starts at document-start
//  ---------------------------------------------------------------------------
//  Lyrics need the user's own Bearer token, and Tidal keeps its login details
//  encrypted in localStorage, so the script instead notes the `Authorization: Bearer`
//  header (and the `countryCode` query value = the user's real storefront) from the
//  player's OWN requests to Tidal. Only when "Download Lyrics button" is already on
//  (read at document-start; switching it on needs a page reload), the script wraps the
//  page's fetch and XMLHttpRequest.open/setRequestHeader before the player runs (so
//  it sees the first request), which needs
//  `@run-at document-start` and `@grant unsafeWindow` (Spotify/Qobuz Enhancer do the
//  same); everything else starts at page-ready. The wrappers are read-only
//  pass-throughs: they only look at the URL and headers of requests to an explicit
//  allow-list of Tidal hosts, never read a body or a response, never change the call,
//  and keep the token in memory only (never stored, logged, shown or exported).
//
//  LYRICS — how it works (off by default; menu toggle "Download Lyrics button")
//  ---------------------------------------------------------------------------
//    • WHO CAN USE IT — logged-in subscribers; lyrics need the captured session.
//      Without one, clicking the button explains what to do ("play something once").
//    • REQUEST — per track, newest endpoint first: openapi.tidal.com/v2
//      /tracks/<id>/relationships/lyrics?include=lyrics (what Tidal's own player
//      uses; `lrcText` + `text`), and only if that fails outright (network error,
//      timeout, 5xx, unreadable reply) api.tidal.com/v1/tracks/<id>/lyrics
//      (`subtitles` + `lyrics`). "No lyrics" (404, empty list, status not OK) is not
//      retried. The `countryCode` is the player's real storefront when it was seen,
//      else the Country-code setting. Page fetches with a 15 second limit
//      (fetchJson), 4 tracks at a time; no @connect is needed. The Bearer token is
//      only ever sent to api.tidal.com / openapi.tidal.com (lyricsGet refuses any
//      other host and uses redirect: 'error', so a redirect can't carry it elsewhere).
//    • TIERS — Tidal has NO word timing: only Line-by-Line (.lrc) and Static (.txt).
//      parseLrc turns Tidal's LRC into the shared model: multi-stamp lines
//      (`[01:02.34][02:18.56]Hook`) become one entry per stamp, tag lines such as
//      `[ar:…]` are skipped, blank timed lines are kept, entries are sorted by time.
//      Tracks without timing fall back to static. No header tags are written.
//    • OUTPUT — "<disc> - <NN> - <title>.lrc|.txt"; several files become a
//      store-only ZIP. Right-to-left text is saved exactly as Tidal sends it.
//    • PRIVACY — lyric text goes only into downloaded files, never into the page, the
//      console or "Copy as JSON". Lyrics are licensed content: personal use only.
//
//  Every feature is independently toggleable from the userscript-manager menu
//  (GM_registerMenuCommand, persisted via GM_get/setValue, with live-updating
//  labels). Tidal is a single-page app, so a route observer re-runs the header
//  logic on navigation; the reliable UI lives in a body-mounted panel (Tidal's DOM
//  classes are hashed/volatile, like Apple's).
//
//  This script ships verbatim (no build step). Keep these comments accurate when you
//  edit it — see the repo standing task on annotations.
// ===========================================================================

(function () {
  'use strict';

  if (window.__tidalEnhancer_loaded) return;
  window.__tidalEnhancer_loaded = true;

  // -------------------------------------------------------------------------
  //  Section 0 — session capture (runs at document-start, BEFORE the player loads)
  // -------------------------------------------------------------------------
  //
  //  WHY: Tidal's lyrics need the user's OWN login token (an OAuth "Bearer" token).
  //  Tidal now stores its login details ENCRYPTED in localStorage, so the script
  //  cannot read the token from storage. Instead it quietly watches the player's own
  //  requests and notes the `Authorization: Bearer …` header the player already
  //  sends to Tidal's servers (the same technique this repo's Spotify Enhancer uses).
  //  The player sends it early, so the watcher must be installed at document-start,
  //  before the player's first request (hence `@run-at document-start` and
  //  `@grant unsafeWindow`: the page's real fetch/XMLHttpRequest live there).
  //
  //  SAFETY RULES (security-reviewed; keep them true when editing):
  //    1. READ-ONLY. The wrappers only read the request URL and its headers. They never
  //       read a request body, never read a response, and never change, delay or
  //       fail the call: every argument is passed straight through and the original
  //       function's own return value (promise / undefined) is returned untouched.
  //       Everything we do is inside try/catch, so a bug here can never break Tidal.
  //    2. ALLOW-LIST. A header is only read when the request URL's host is EXACTLY one
  //       of TOKEN_HOSTS (parsed with the URL class, so `https://tidal.com@evil.test/`
  //       is correctly seen as evil.test and ignored). Another site's token is never
  //       picked up.
  //    3. MEMORY ONLY. The token lives in `capturedToken` below. It is never saved
  //       (no GM_setValue), never logged, never shown, never put in "Copy as JSON" or
  //       an error message, and is only ever sent back to LYRICS_HOSTS (Tidal itself).
  //    0. ONLY WHEN WANTED. Nothing is wrapped unless "Download Lyrics button" was
  //       already on when the page loaded (maybeInstallTokenCapture); enabling it from
  //       the menu takes effect after a page reload.
  //    4. QUIET FAILURE. If hooking fails (a locked-down browser, an unexpected
  //       sandbox), nothing breaks; lyrics then just report "no session captured".
  //    5. NO DOUBLE WRAPPING. Each wrapper is registered in a WeakSet, so installing
  //       twice from THIS script copy cannot wrap our own wrapper again. (The set is
  //       per script copy; an SPA navigation never re-runs a userscript, and if the
  //       user installed a second copy of this script it would simply wrap once more,
  //       harmlessly: each layer is a read-only pass-through.)
  //    6. FIREFOX SANDBOX. Where the manager provides `exportFunction` (Firefox
  //       Greasemonkey/Violentmonkey/Tampermonkey), wrappers are exported into the
  //       page before being assigned, so the page's own code may call them. No extra
  //       @grant is declared for it (same as this repo's MetaincDL); elsewhere the
  //       wrapper is assigned directly.
  //
  //  Also noted from the same requests: the `countryCode=XX` query value, which is
  //  the user's REAL Tidal storefront (lyrics availability depends on it).

  /** The only hosts whose requests we ever read headers/countryCode from. */
  const TOKEN_HOSTS = new Set([
    'api.tidal.com',
    'openapi.tidal.com',
    'listen.tidal.com',
    'tidal.com',
    'www.tidal.com',
  ]);
  /** The only hosts the captured token may ever be sent to (the lyrics calls). */
  const LYRICS_HOSTS = new Set(['api.tidal.com', 'openapi.tidal.com']);

  let capturedToken = null; // the player's Bearer token (memory only!)
  let capturedCountry = null; // the player's real storefront, e.g. "GB"
  const wrappedFns = new WeakSet(); // our own wrappers, to avoid wrapping twice
  const xhrUrls = new WeakMap(); // XHR instance -> allow-listed URL it was opened with

  /**
   * Turn a fetch()/XHR "URL-ish" argument into text WITHOUT guessing: a string is used
   * as is; a URL-like object (a Request has a string `.url`, a URL has a string
   * `.href`, which also works across windows) gives that string; anything else
   * (undefined, a number, a plain object whose toString would give "[object Object]")
   * gives null so it can never turn into a bogus https://listen.tidal.com/... address.
   * @param {*} x
   * @returns {string|null}
   */
  function requestUrlText(x) {
    if (typeof x === 'string') return x;
    if (x && typeof x === 'object') {
      if (typeof x.url === 'string') return x.url;
      if (typeof x.href === 'string') return x.href;
    }
    return null;
  }

  /**
   * Decide whether `url` points at an allow-listed Tidal host.
   * @param {string} url - absolute or relative request URL; non-strings and the empty
   *   string are rejected.
   * @param {Set<string>} [hosts] - the allow-list to test against.
   * @returns {URL|null} the parsed URL when it is https on an allowed host, else null.
   */
  function allowedTidalUrl(url, hosts = TOKEN_HOSTS) {
    if (typeof url !== 'string' || !url) return null;
    try {
      const u = new URL(url, location.href);
      return u.protocol === 'https:' && hosts.has(u.hostname.toLowerCase()) ? u : null;
    } catch {
      return null;
    }
  }

  /** Read one header (case-insensitive) from a Headers-like object, an array of pairs or
   *  a plain object. Returns null when absent. Never throws. */
  function readHeader(headers, key) {
    try {
      if (!headers) return null;
      // Headers object (duck-typed: `instanceof Headers` fails for another window's class)
      if (typeof headers.get === 'function') return headers.get(key);
      if (Array.isArray(headers)) {
        const e = headers.find((p) => p && String(p[0]).toLowerCase() === key);
        return e ? e[1] : null;
      }
      if (typeof headers === 'object') {
        for (const n of Object.keys(headers)) if (n.toLowerCase() === key) return headers[n];
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  /** Remember a Bearer token from an Authorization header VALUE (only that form). */
  function noteAuthValue(value) {
    const m = /^bearer\s+(\S{8,8192})$/i.exec(String(value || '').trim());
    if (m) capturedToken = m[1];
  }

  /** Remember the countryCode query value of an allow-listed request URL. */
  function noteCountry(u) {
    const cc = u.searchParams.get('countryCode');
    if (cc && /^[A-Za-z]{2}$/.test(cc)) capturedCountry = cc.toUpperCase();
  }

  /**
   * Inspect one fetch() call's ARGUMENTS (never its body or response). Reads only
   * `input.url` (or `.href`) / the URL string, `init.headers` and `input.headers`.
   */
  function captureFromFetchArgs(input, init) {
    const u = allowedTidalUrl(requestUrlText(input));
    if (!u) return;
    noteCountry(u);
    const headers = init && init.headers !== undefined ? init.headers : input && input.headers;
    const auth = readHeader(headers, 'authorization');
    if (auth) noteAuthValue(auth);
  }

  /**
   * Hand a wrapper to the page: via exportFunction(fn, w) when the userscript manager
   * provides it (Firefox's content-script sandbox needs this so the page may call the
   * function), else the function itself. The exported copy is registered in wrappedFns
   * too, so reading it back later is still recognised as ours.
   * @param {Function} fn
   * @param {Window} w
   * @returns {Function}
   */
  function exportWrapper(fn, w) {
    let out = fn;
    if (typeof globalThis.exportFunction === 'function') out = globalThis.exportFunction(fn, w);
    wrappedFns.add(fn);
    wrappedFns.add(out);
    return out;
  }

  /**
   * Wrap the page's fetch and XMLHttpRequest so captureFromFetchArgs / noteAuthValue
   * see the player's own requests. `w` is the page window (unsafeWindow). Each
   * wrapper calls the ORIGINAL with the same `this` and arguments and returns its
   * result unchanged. XHR: `open` records the URL (only if allow-listed) and
   * `setRequestHeader` reads the Authorization value for such requests; `send` (the
   * only place a body appears) is deliberately NOT wrapped.
   * @param {Window} w
   */
  function installTokenCapture(w) {
    try {
      const origFetch = w.fetch;
      if (typeof origFetch === 'function' && !wrappedFns.has(origFetch)) {
        const wrapper = function (input, init) {
          try {
            captureFromFetchArgs(input, init);
          } catch {
            /* never break the player */
          }
          return origFetch.apply(this, arguments);
        };
        w.fetch = exportWrapper(wrapper, w);
      }
    } catch {
      /* hooking failed — degrade silently */
    }
    try {
      const proto = w.XMLHttpRequest.prototype;
      const origOpen = proto.open;
      const origSet = proto.setRequestHeader;
      if (!wrappedFns.has(origOpen)) {
        const openWrapper = function (method, url) {
          try {
            const u = allowedTidalUrl(requestUrlText(url));
            if (u) {
              xhrUrls.set(this, u);
              noteCountry(u);
            } else {
              // Re-opened to a non-allowed URL: forget the earlier allowed one so a
              // later setRequestHeader on this XHR can never be captured.
              xhrUrls.delete(this);
            }
          } catch {
            /* ignore */
          }
          return origOpen.apply(this, arguments);
        };
        const setWrapper = function (name, value) {
          try {
            if (/^authorization$/i.test(name) && xhrUrls.has(this)) noteAuthValue(value);
          } catch {
            /* ignore */
          }
          return origSet.apply(this, arguments);
        };
        proto.open = exportWrapper(openWrapper, w);
        proto.setRequestHeader = exportWrapper(setWrapper, w);
      }
    } catch {
      /* hooking failed — degrade silently */
    }
  }

  /**
   * Install the capture ONLY when the user has switched on "Download Lyrics button".
   * The setting is read straight from GM storage (the `settings` object is built
   * later, in Section 1); GM_getValue works synchronously at document-start. With the
   * feature off (the default) the page's fetch/XHR are never touched at all. Turning
   * the feature on later therefore needs a page reload before a session can be seen.
   * @param {Window} w - the page window (unsafeWindow).
   * @returns {boolean} true when the capture was installed.
   */
  function maybeInstallTokenCapture(w) {
    let wanted = false;
    try {
      wanted = GM_getValue('downloadLyrics', false) === true;
    } catch {
      /* GM storage unavailable: treat as off */
    }
    if (!wanted) return false;
    installTokenCapture(w);
    return true;
  }

  // Run immediately: at document-start this is before the player's own code.
  maybeInstallTokenCapture(typeof unsafeWindow !== 'undefined' ? unsafeWindow : window);

  // -------------------------------------------------------------------------
  //  Section 1 — constants & settings
  // -------------------------------------------------------------------------

  const API = 'https://api.tidal.com/v1';
  // Public, login-free Tidal "app token" for catalog reads (sent as X-Tidal-Token).
  // Verified working 2026-06-17; if Tidal rotates it, replace it here.
  const TOKEN = 'CzET4vdadNUFQ5JU';
  const COVER_BASE = 'https://resources.tidal.com/images';

  const HARMONY_BASE = 'https://harmony.pulsewidth.org.uk';
  const HARMONY_PROVIDERS = [
    'musicbrainz',
    'discogs',
    'deezer',
    'itunes',
    'spotify',
    'tidal',
    'qobuz',
    'beatport',
  ];

  const MAGICISRC_BASE = 'https://magicisrc.kepstin.ca/';
  const MUSICBRAINZ_BASE = 'https://musicbrainz.org/ws/2';
  const MB_USER_AGENT = `TidalEnhancer/${(typeof GM_info !== 'undefined' && GM_info?.script?.version) || '1.0.0'} (https://github.com/Skriptey/Userscripts)`;

  // Tidal quality/format tag → display badge. "premium" tags get the accent colour.
  const FORMAT_LABELS = {
    HIRES_LOSSLESS: 'Hi-Res Lossless',
    HI_RES_LOSSLESS: 'Hi-Res Lossless',
    HI_RES: 'Hi-Res',
    LOSSLESS: 'Lossless',
    DOLBY_ATMOS: 'Dolby Atmos',
    SONY_360RA: '360 Reality Audio',
    HIGH: 'High (AAC)',
    LOW: 'Low (AAC)',
    STEREO: 'Stereo',
  };
  const PREMIUM_TAGS = new Set([
    'HIRES_LOSSLESS',
    'HI_RES_LOSSLESS',
    'HI_RES',
    'LOSSLESS',
    'DOLBY_ATMOS',
    'SONY_360RA',
  ]);

  const DEFAULTS = {
    showFormats: true, // FEATURE: audio-quality badges (inline + panel)
    autoBadges: true, // sub-option: inject quality badges near the title
    showBarcodeIsrc: true, // FEATURE: barcode (UPC) + per-track ISRCs (panel)
    showCredits: true, // FEATURE: full credits in the panel
    coverArt: true, // FEATURE: cover-art download button
    harmonyLookup: true, // FEATURE: Harmony cross-service lookup
    downloadLyrics: false, // FEATURE: Download Lyrics button (line-by-line / static) — OFF by default
    country: 'US', // Tidal storefront/country code for the API
  };
  const settings = loadSettings();

  function loadSettings() {
    const s = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      try {
        const v = GM_getValue(k, undefined);
        if (v !== undefined && v !== null) s[k] = v;
      } catch {
        /* GM storage unavailable */
      }
    }
    return s;
  }
  function saveSetting(k, v) {
    settings[k] = v;
    try {
      GM_setValue(k, v);
    } catch {
      /* ignore */
    }
  }

  const entityCache = new Map();

  // -------------------------------------------------------------------------
  //  Section 2 — small utilities
  // -------------------------------------------------------------------------

  /** Tiny hyperscript helper — textContent only (never innerHTML). */
  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function')
          node.addEventListener(k.slice(2), v);
        else if (v != null) node.setAttribute(k, v);
      }
    }
    for (const c of kids)
      if (c != null) node.append(c.nodeType ? c : document.createTextNode(String(c)));
    return node;
  }

  function toast(text) {
    try {
      GM_notification({ title: 'Tidal Enhancer', text, silent: true, timeout: 2500 });
    } catch {
      /* ignore */
    }
  }

  function copy(text, label) {
    try {
      GM_setClipboard(String(text ?? ''));
      toast(`${label || 'Copied'} ✓`);
    } catch {
      toast('Copy failed');
    }
  }

  function safeName(s) {
    return String(s || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Map Tidal quality fields → display badges [{label, premium}] (de-duplicated). */
  function qualityBadges(audioQuality, tags, modes) {
    const all = [...(tags || []), ...(modes || []), ...(audioQuality ? [audioQuality] : [])];
    const seen = new Set();
    const out = [];
    for (const raw of all) {
      const key = String(raw).toUpperCase();
      const label = FORMAT_LABELS[key] || key;
      if (seen.has(label) || label === 'Stereo') continue; // Stereo is implied; skip the noise
      seen.add(label);
      out.push({ label, premium: PREMIUM_TAGS.has(key) });
    }
    return out;
  }

  /** Expand a Tidal cover UUID to a resources.tidal.com image URL at `size` px. */
  function coverUrl(cover, size = 1280) {
    if (!cover) return null;
    return `${COVER_BASE}/${String(cover).replace(/-/g, '/')}/${size}x${size}.jpg`;
  }

  // --- Network helpers (every request has a 15 s time limit) ------------------

  /** How long any network call may take before we give up on it. */
  const REQUEST_TIMEOUT_MS = 15000;

  /**
   * Promise wrapper around GM_xmlhttpRequest that REALLY enforces a time limit.
   *
   * WHY THIS EXISTS: GM_xmlhttpRequest only fires `ontimeout` when the request is
   * given a `timeout` value in milliseconds. An earlier version of this script had
   * an `ontimeout` handler but no `timeout:` value, so a stalled MusicBrainz call
   * could hang forever and the handler was dead code. Here `timeout` is always set,
   * and all three failure paths (timeout, network error, abort) reject the promise.
   * Each rejection carries `err.status` ('timeout' | 'network' | 'abort') so callers
   * can tell them apart.
   *
   * @param {object} opts - the GM_xmlhttpRequest options (method, url, headers, …).
   * @param {number} [ms] - time limit in milliseconds.
   * @returns {Promise<object>} resolves with the GM response (any HTTP status).
   */
  function gmRequest(opts, ms = REQUEST_TIMEOUT_MS) {
    const fail = (message, status) => Object.assign(new Error(message), { status });
    return new Promise((resolve, reject) => {
      try {
        GM_xmlhttpRequest({
          ...opts,
          timeout: ms,
          onload: resolve,
          onerror: () => reject(fail('network error', 'network')),
          ontimeout: () => reject(fail('timeout', 'timeout')),
          onabort: () => reject(fail('aborted', 'abort')),
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * fetch() + JSON with a time limit (plain page fetch, so the browser's own
   * cookies and CORS rules apply — used for Tidal's own hosts).
   *
   * fetch() has no timeout option, so an AbortController cancels it when the timer
   * fires. The timer also covers reading the response body. Errors carry
   * `err.status`: the HTTP status number, or 'timeout' / 'network'.
   *
   * @param {string} url
   * @param {RequestInit} [init] - fetch options (method, headers, body, credentials…).
   * @param {number} [ms] - time limit in milliseconds.
   * @returns {Promise<any>} the parsed JSON body.
   */
  async function fetchJson(url, init = {}, ms = REQUEST_TIMEOUT_MS) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, ms);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      return await res.json();
    } catch (err) {
      if (timedOut) throw Object.assign(new Error('timeout'), { status: 'timeout' });
      if (err && err.status === undefined && err.name === 'TypeError') err.status = 'network';
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // --- Harmony --------------------------------------------------------------

  /**
   * Normalise a human-formatted barcode into the bare digit string ("GTIN")
   * that machine consumers accept, or '' when the value cannot plausibly be one.
   *
   * WHY THIS EXISTS: Tidal's `upc` field is usually clean digits already, but
   * this helper is shared byte-for-byte with this repo's other Harmony-linked
   * scripts (discogs-enhancer in particular, where Discogs stores barcodes
   * exactly as printed — "4 943674 060023", "7-24385-12332-1", scanner cruft,
   * or placeholder text like "none"). It is kept here defensively in case Tidal
   * ever returns a formatted value. Harmony's /release endpoint validates
   * ?gtin= with /^\d+$/ plus a length gate of {8, 12, 13, 14} and hard-errors on
   * anything else ("GTIN '…' contains invalid non-numeric characters") — it
   * only .trim()s the value, it never strips interior spaces or hyphens
   * (verified in kellnerd/harmony utils/gtin.ts + server/state.ts). Likewise
   * MusicBrainz's Lucene `barcode:` search only matches the bare digit string.
   * So before a barcode leaves this script for a machine consumer we:
   *
   *   1. map fullwidth digits (U+FF10–U+FF19, seen on Japanese releases) to
   *      ASCII, then BAIL OUT to '' if any OTHER Unicode decimal-digit family
   *      (Arabic-Indic, Devanagari, …) still remains — stripping those instead
   *      of rejecting them could silently drop one digit and truncate the code
   *      into a shorter value that still happens to pass the length gate below,
   *      i.e. a wrong-but-plausible GTIN;
   *   2. strip every non-ASCII-digit character: spaces, hyphens, dots, NBSP
   *      U+00A0, narrow NBSP U+202F, figure space U+2007, tabs, '>' scanner
   *      arrows … everything;
   *   3. length-gate to the valid GTIN lengths {8, 12, 13, 14} (EAN-8, UPC-A,
   *      EAN-13, GTIN-14). Anything else — a catalogue number, "none" (no
   *      digits), or two barcodes mashed into one field — returns '' so
   *      callers send NOTHING rather than junk (Harmony treats an empty/absent
   *      gtin as harmless and still does the URL-based lookup). NOTE: this also
   *      means a clean but non-GTIN-length numeric barcode (e.g. 10 digits) is
   *      no longer sent to MusicBrainz either, even though MB's `barcode` field
   *      itself has no length restriction — a small, deliberate trade-off in
   *      favour of one shared, simple helper (see lookupMusicBrainzMbid below).
   *
   * Leading zeros are preserved (string ops only, never Number()): Harmony
   * accepts a UPC-12 as-is and a zero-padded EAN-13 equally, but an 11-digit
   * string with a lost leading zero would be rejected. We deliberately do NOT
   * validate the check digit: a mistyped source barcode with a valid length
   * should reach Harmony verbatim so the user sees its precise "Checksum of
   * GTIN '…' is invalid" feedback instead of a silent no-op here.
   *
   * NOTE: intentionally NOT applied to the panel display, the "Copy barcode"
   * button, or the JSON export — those keep the source service's raw
   * formatting (fidelity to what the page shows); normalisation happens only
   * where the value flows out to a machine consumer (Harmony URL,
   * MusicBrainz barcode query).
   *
   * @param {string|number|null|undefined} value - Raw barcode/UPC/GTIN as
   *   provided by the source service (may be human-formatted or junk).
   * @returns {string} Bare ASCII digits of a plausible GTIN, or '' if none.
   */
  function normaliseGtin(value) {
    if (value === null || value === undefined) return '';
    // 1. fullwidth digits → ASCII (fixed charcode offset 0xFEE0)
    const mapped = String(value).replace(/[０-９]/g, (d) =>
      String.fromCharCode(d.charCodeAt(0) - 0xfee0),
    );
    // 2. any OTHER Unicode decimal-digit family left after the fullwidth
    //    mapping would be silently dropped by the ASCII-only strip below —
    //    bail out rather than risk a truncated-but-valid-length wrong code.
    if (/\p{Nd}/u.test(mapped.replace(/[0-9]/g, ''))) return '';
    // 3. drop everything that is not an ASCII digit
    const digits = mapped.replace(/[^0-9]/g, '');
    // 4. only plausible GTIN lengths pass (EAN-8 / UPC-A / EAN-13 / GTIN-14)
    return [8, 12, 13, 14].includes(digits.length) ? digits : '';
  }

  /**
   * Build a Harmony (harmony.pulsewidth.org.uk) release-lookup URL for a Tidal
   * album, with every known provider pre-selected (empty provider params are
   * Harmony's documented way to enable a provider without pinning an ID) and
   * the GTIN normalised to a bare digit string first — see normaliseGtin. An
   * empty gtin= is harmless: Harmony skips the GTIN-based lookup and falls
   * back to the URL-based one.
   * @param {string} url - The Tidal album page URL.
   * @param {string} gtin - Raw barcode/UPC as provided by Tidal (normalised here).
   * @returns {string} Full Harmony /release URL.
   */
  function buildHarmonyUrl(url, gtin) {
    const p = new URLSearchParams();
    p.set('url', url);
    p.set('gtin', normaliseGtin(gtin));
    p.set('region', '');
    for (const provider of HARMONY_PROVIDERS) p.set(provider, '');
    return `${HARMONY_BASE}/release?${p.toString()}`;
  }
  function tidalAlbumUrl(id) {
    return `https://tidal.com/browse/album/${id}`;
  }
  function openHarmony(model) {
    window.open(buildHarmonyUrl(tidalAlbumUrl(model.id), model.upc), '_blank', 'noopener');
  }

  // --- MagicISRC via a MusicBrainz barcode lookup (explicit click only) ------
  /**
   * Resolve a MusicBrainz release MBID from a barcode via the MB Lucene search.
   * The barcode is normalised to a bare digit string first (see normaliseGtin) —
   * MusicBrainz's `barcode:` field query only matches digits-only, so a
   * human-formatted value (spaces/hyphens) would tokenise and never match. A
   * value that isn't a plausible GTIN (placeholder text, wrong length) resolves
   * to `null` immediately with no network call, same as a genuine "no match".
   * @param {string} upc - Raw barcode/UPC as provided by Tidal.
   * @returns {Promise<string|null>} The matched release MBID, or null.
   */
  function lookupMusicBrainzMbid(upc) {
    upc = normaliseGtin(upc);
    if (!upc) return Promise.resolve(null); // no plausible GTIN → same as 'no MB match'
    const url = `${MUSICBRAINZ_BASE}/release?query=barcode:${encodeURIComponent(upc)}&fmt=json`;
    return gmRequest({
      method: 'GET',
      url,
      headers: { 'User-Agent': MB_USER_AGENT, Accept: 'application/json' },
    }).then((res) => {
      if (res.status < 200 || res.status >= 300) throw new Error(`MusicBrainz HTTP ${res.status}`);
      let data;
      try {
        data = JSON.parse(res.responseText);
      } catch {
        throw new Error('MusicBrainz returned non-JSON');
      }
      const releases = Array.isArray(data.releases) ? data.releases : [];
      if (!releases.length) return null;
      const official = releases.find((r) => r.status === 'Official');
      return (official || releases[0]).id || null;
    });
  }
  function buildMagicIsrcUrl(mbid, isrcs) {
    const p = new URLSearchParams();
    p.set('mbid', mbid);
    isrcs.forEach((c, i) => p.set(`isrc${i + 1}`, c));
    return `${MAGICISRC_BASE}?${p.toString()}`;
  }
  async function submitToMagicIsrc(model) {
    const isrcs = model.tracks.map((t) => t.isrc).filter(Boolean);
    if (!isrcs.length) return;
    // Test the NORMALISED value: placeholder/junk barcodes ("none", a catalogue
    // number, etc.) should get this accurate toast immediately rather than a
    // doomed MusicBrainz round-trip (lookupMusicBrainzMbid normalises again
    // internally — normalisation is idempotent, so this is just an early exit).
    if (!normaliseGtin(model.upc))
      return toast('No barcode on this release — use the Harmony button to match/add it');
    toast('Looking up MusicBrainz…');
    let mbid;
    try {
      mbid = await lookupMusicBrainzMbid(model.upc);
    } catch (err) {
      return toast(`MusicBrainz lookup failed: ${err.message}`);
    }
    if (!mbid)
      return toast(
        'No MusicBrainz release for this barcode — use the Harmony button to match/add it',
      );
    window.open(buildMagicIsrcUrl(mbid, isrcs), '_blank', 'noopener');
  }

  /** Download the album's highest-resolution cover art. */
  async function downloadCoverArt(model) {
    const url = coverUrl(model.cover, 1280);
    if (!url) return toast('No cover art found');
    toast('Downloading cover art…');
    try {
      const blob = await (await fetch(url)).blob();
      downloadBlob(blob, `${safeName(model.artist)} - ${safeName(model.name)}_Cover.jpg`);
      toast('Cover art saved ✓');
    } catch (err) {
      toast(`Cover art failed: ${err.message}`);
    }
  }

  // -------------------------------------------------------------------------
  //  Section 2b — files, ZIP and LRC writers (copied verbatim from ITAM Enhancer)
  // -------------------------------------------------------------------------
  //
  //  There is no build step, so shared code is COPIED between scripts. These pieces
  //  are kept identical to scripts/ITAMenhancer/ITAMenhancer.user.js (only the CSS
  //  class prefix differs) so drift between the two is easy to spot. The ZIP writer
  //  is hand-rolled on purpose: JSZip hung under strict page environments, whereas
  //  this synchronous writer has no dependency and cannot stall.

  /** Trigger a browser download of a Blob under the given filename. */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // CRC-32 (IEEE) — precomputed table for the ZIP writer below.
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /** Build a ZIP (STORE — no compression) from [{name, text}|{name, bytes}]
   *  SYNCHRONOUSLY → Blob. We hand-roll this instead of JSZip because JSZip's
   *  generateAsync HANGS under Apple Music's environment (it never resolves, which
   *  made a lyrics download "zip … then time out → dozens of individual files" that
   *  the browser then throttles). A sync writer can't hang, needs no dependency, and
   *  STORE is ideal here (text/already-compressed media don't benefit from DEFLATE). */
  function buildStoreZip(files) {
    const enc = new TextEncoder();
    const chunks = []; // body: local headers + data, in order
    const central = []; // central-directory records, filled as we go
    let offset = 0;
    const u16 = (n) => [n & 0xff, (n >> 8) & 0xff];
    const u32 = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const data = f.bytes || enc.encode(f.text || '');
      const crc = crc32(data);
      const size = data.length;
      // Local file header (sig, ver 2.0, flags 0, STORE, time 0, date 1980-01-01).
      const lfh = [
        ...u32(0x04034b50),
        ...u16(20),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0x21),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(nameBytes.length),
        ...u16(0),
      ];
      chunks.push(new Uint8Array(lfh), nameBytes, data);
      central.push({ nameBytes, crc, size, offset });
      offset += lfh.length + nameBytes.length + size;
    }
    const cdStart = offset;
    let cdSize = 0;
    for (const e of central) {
      const cdh = [
        ...u32(0x02014b50),
        ...u16(20),
        ...u16(20),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0x21),
        ...u32(e.crc),
        ...u32(e.size),
        ...u32(e.size),
        ...u16(e.nameBytes.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(e.offset),
      ];
      chunks.push(new Uint8Array(cdh), e.nameBytes);
      cdSize += cdh.length + e.nameBytes.length;
    }
    chunks.push(
      new Uint8Array([
        ...u32(0x06054b50),
        ...u16(0),
        ...u16(0),
        ...u16(central.length),
        ...u16(central.length),
        ...u32(cdSize),
        ...u32(cdStart),
        ...u16(0),
      ]),
    );
    return new Blob(chunks, { type: 'application/zip' });
  }

  /** Run `fn(item, index)` over `items` with at most `limit` running at once,
   *  keeping results in input order. Used for the per-track lyrics requests: a 30-track
   *  album fired all at once is the kind of burst a streaming service's network edge may answer with
   *  403/429, so only a few run side by side. `fn` should not throw (catch inside). */
  async function pool(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    const worker = async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
  }

  /** Format seconds as an LRC timestamp, e.g. secToLrc(63.48) → "[01:03.48]". */
  function secToLrc(sec, open = '[', close = ']') {
    sec = Math.max(0, sec || 0);
    const mins = Math.floor(sec / 60);
    const secs = (sec - mins * 60).toFixed(2);
    return `${open}${String(mins).padStart(2, '0')}:${secs.padStart(5, '0')}${close}`;
  }

  // The shared lyrics model the writers below read (times in SECONDS):
  //   { wordTimed, lineTimed, lines: [{ begin, end, text, words: [] }] }
  // Tidal has no word timing, so `words` is always empty and only the line-LRC and
  // plain-text writers are copied here (ITAM's word-LRC writer is not needed).

  /** Standard line-LRC: "[mm:ss.cc]line". */
  function lyricsToLineLrc(parsed) {
    return parsed.lines.map((ln) => secToLrc(ln.begin) + ln.text).join('\n');
  }

  /** Timing-stripped plain text. */
  function lyricsToPlain(parsed) {
    return parsed.lines.map((ln) => ln.text).join('\n');
  }

  /** "<disc> - <NN> - <title>" filename stem (track number zero-padded). */
  function lyricsFileStem(t) {
    return `${t.disc || 1} - ${String(t.track || 0).padStart(2, '0')} - ${safeName(t.name) || 'Untitled'}`;
  }

  // -------------------------------------------------------------------------
  //  Section 3 — Tidal catalog API
  // -------------------------------------------------------------------------

  /** GET a Tidal API path → parsed JSON (plain fetch; api.tidal.com is CORS-open). */
  async function apiGet(path) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(
      `${API}${path}${sep}countryCode=${encodeURIComponent(settings.country)}`,
      {
        headers: { 'X-Tidal-Token': TOKEN },
      },
    );
    if (!res.ok) throw new Error(`Tidal API HTTP ${res.status}`);
    return res.json();
  }

  /** Fetch + normalise an album/track into a flat model. */
  async function fetchEntity(page) {
    if (entityCache.has(page.id)) return entityCache.get(page.id);
    let model;
    if (page.type === 'album') {
      const a = await apiGet(`/albums/${page.id}`);
      const tracksResp = await apiGet(`/albums/${page.id}/tracks?limit=100`);
      model = parseAlbum(a, tracksResp.items || []);
      if (settings.showCredits) {
        try {
          const credits = await apiGet(
            `/albums/${page.id}/items/credits?limit=100&includeContributors=true`,
          );
          model.credits = parseCredits(credits.items || []);
        } catch {
          model.credits = [];
        }
      }
    } else {
      const t = await apiGet(`/tracks/${page.id}`);
      model = parseTrack(t);
    }
    entityCache.set(page.id, model);
    return model;
  }

  function parseAlbum(a, trackItems) {
    return {
      kind: 'album',
      id: a.id,
      name: a.title || '',
      artist:
        (a.artist && a.artist.name) || (a.artists && a.artists.map((x) => x.name).join(', ')) || '',
      upc: a.upc || '',
      copyright: a.copyright || '',
      releaseDate: a.releaseDate || a.streamStartDate || '',
      cover: a.cover || '',
      badges: qualityBadges(a.audioQuality, a.mediaMetadata && a.mediaMetadata.tags, a.audioModes),
      tracks: trackItems.filter(Boolean).map((t, i) => ({
        id: t.id,
        track: t.trackNumber || i + 1,
        disc: t.volumeNumber || 1,
        name: t.title || '',
        artist:
          (t.artist && t.artist.name) ||
          (t.artists && t.artists.map((x) => x.name).join(', ')) ||
          '',
        isrc: t.isrc || '',
        badges: qualityBadges(
          t.audioQuality,
          t.mediaMetadata && t.mediaMetadata.tags,
          t.audioModes,
        ),
      })),
      credits: [],
    };
  }

  function parseTrack(t) {
    return {
      kind: 'track',
      id: t.id,
      name: t.title || '',
      artist:
        (t.artist && t.artist.name) || (t.artists && t.artists.map((x) => x.name).join(', ')) || '',
      upc: '',
      copyright: t.copyright || '',
      releaseDate: t.streamStartDate || '',
      cover: (t.album && t.album.cover) || '',
      badges: qualityBadges(t.audioQuality, t.mediaMetadata && t.mediaMetadata.tags, t.audioModes),
      tracks: [
        {
          id: t.id,
          track: t.trackNumber || 1,
          disc: t.volumeNumber || 1,
          name: t.title || '',
          artist: (t.artist && t.artist.name) || '',
          isrc: t.isrc || '',
          badges: qualityBadges(
            t.audioQuality,
            t.mediaMetadata && t.mediaMetadata.tags,
            t.audioModes,
          ),
        },
      ],
      credits: [],
    };
  }

  /** Flatten the per-track credits payload into [{ role, names:[…] }] (album-wide). */
  function parseCredits(items) {
    const byRole = new Map();
    for (const it of items) {
      for (const c of it.credits || []) {
        const role = c.type || '';
        const names = (c.contributors || []).map((x) => x.name).filter(Boolean);
        if (!role || !names.length) continue;
        const set = byRole.get(role) || new Set();
        names.forEach((n) => set.add(n));
        byRole.set(role, set);
      }
    }
    return [...byRole.entries()].map(([role, set]) => ({ role, names: [...set] }));
  }

  // -------------------------------------------------------------------------
  //  Section 3b — Tidal lyrics (openapi.tidal.com v2, api.tidal.com v1 fallback)
  // -------------------------------------------------------------------------
  //
  //  Uses the user's own session captured in Section 0 (Bearer token + real
  //  storefront). Tidal has NO word timing, so only line-by-line (.lrc) and static
  //  (.txt) are offered. Each request is a page fetch with a 15 second limit
  //  (fetchJson), at most LYRICS_CONCURRENCY tracks at once. Lyric text is never
  //  logged and never put into the page; the token is only ever sent to LYRICS_HOSTS.

  const LYRICS_V2 = 'https://openapi.tidal.com/v2';
  const LYRICS_CONCURRENCY = 4; // tracks fetched side by side

  // An LRC timestamp "[mm:ss.xx]" (also "[mm:ss.xxx]" or "[mm:ss]"), a run of them at
  // the start of a line, and Enhanced-LRC word tags "<mm:ss.xx>" that we strip.
  const LRC_STAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const LRC_LEAD_RE = /^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/;
  const LRC_WORD_TAG_RE = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g;

  /**
   * Parse LRC text (Tidal's `lrcText` / `subtitles`) into the shared lyrics model.
   * - reads `[mm:ss.xx]` and `[mm:ss.xxx]` stamps;
   * - a line with SEVERAL stamps (`[01:02.34][02:18.56]Hook`) becomes one entry per
   *   stamp, so a repeated chorus appears at every time;
   * - tag lines such as `[ar:…]` / `[ti:…]` carry no timestamp and are skipped;
   * - blank timed lines are KEPT (they mark instrumental gaps);
   * - entries are SORTED by time (Tidal does not always send them in order); equal
   *   times keep their original order.
   * @param {string} lrc
   * @returns {{wordTimed:boolean,lineTimed:boolean,lines:object[]}|null} null when
   *   the text holds no timed line.
   */
  function parseLrc(lrc) {
    const entries = [];
    for (const raw of String(lrc || '').split(/\r\n|\r|\n/)) {
      const lead = LRC_LEAD_RE.exec(raw);
      if (!lead) continue;
      const text = raw.slice(lead[0].length).replace(LRC_WORD_TAG_RE, '').trim();
      for (const m of lead[0].matchAll(LRC_STAMP_RE)) {
        const begin = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(`0.${m[3]}`) : 0);
        entries.push({ begin, text, order: entries.length });
      }
    }
    if (!entries.length) return null;
    entries.sort((a, b) => a.begin - b.begin || a.order - b.order);
    const lines = entries.map((e, i) => ({
      begin: e.begin,
      end: i + 1 < entries.length ? entries[i + 1].begin : e.begin,
      text: e.text,
      words: [],
    }));
    return { wordTimed: false, lineTimed: true, lines };
  }

  /**
   * Plain lyrics text → the shared model (untimed). Keeps blank lines between verses,
   * drops leading/trailing blanks. Right-to-left text is saved exactly as Tidal sends
   * it (LRC/TXT have no way to mark direction).
   * @param {string} text
   * @returns {{wordTimed:boolean,lineTimed:boolean,lines:object[]}|null}
   */
  function parseStaticText(text) {
    const rows = String(text || '')
      .split(/\r\n|\r|\n/)
      .map((l) => l.trimEnd());
    while (rows.length && !rows[0]) rows.shift();
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    if (!rows.length) return null;
    return {
      wordTimed: false,
      lineTimed: false,
      lines: rows.map((t) => ({ begin: 0, end: 0, text: t, words: [] })),
    };
  }

  /**
   * Choose what to write for one track from the raw `{ text, lrc }` Tidal sent.
   * 'line' → synced .lrc when Tidal has timing, else falls back to static; 'static'
   * → .txt (built from the timed lines when Tidal sent no plain text).
   * @param {{text?:string, lrc?:string}} raw
   * @param {'line'|'static'} tier
   * @returns {{text:string, ext:string, kind:'line'|'static'}|null}
   */
  function pickTidalLyrics(raw, tier) {
    if (!raw) return null;
    const timed = raw.lrc ? parseLrc(raw.lrc) : null;
    if (tier !== 'static' && timed)
      return { text: lyricsToLineLrc(timed), ext: 'lrc', kind: 'line' };
    const plain = parseStaticText(raw.text) || (timed && parseStaticText(lyricsToPlain(timed)));
    if (plain) return { text: lyricsToPlain(plain), ext: 'txt', kind: 'static' };
    return null;
  }

  /** The storefront to ask for: the player's real one when seen, else the setting. */
  function lyricsCountry() {
    return capturedCountry || settings.country;
  }

  /**
   * GET one lyrics URL with the captured token. Refuses (before any request) any URL
   * that is not on LYRICS_HOSTS, so the token can only ever go to Tidal.
   * A 401 means the token expired: it is forgotten so the player's next request
   * supplies a fresh one.
   */
  async function lyricsGet(url, extraHeaders) {
    if (!capturedToken) throw Object.assign(new Error('no session'), { status: 'login' });
    if (!allowedTidalUrl(url, LYRICS_HOSTS))
      throw Object.assign(new Error('blocked host'), { status: 'blocked' });
    try {
      return await fetchJson(url, {
        headers: { Authorization: `Bearer ${capturedToken}`, ...extraHeaders },
        // A redirect is a failure (fetch rejects with a TypeError, handled like any
        // network error): the Authorization header must never be re-sent anywhere else.
        redirect: 'error',
      });
    } catch (err) {
      if (err && err.status === 401) capturedToken = null;
      throw err;
    }
  }

  /** v2 (what Tidal's web player uses now). `data: []` / no `included` = no lyrics. */
  async function fetchLyricsV2(trackId) {
    const url =
      `${LYRICS_V2}/tracks/${encodeURIComponent(trackId)}/relationships/lyrics` +
      `?include=lyrics&countryCode=${encodeURIComponent(lyricsCountry())}`;
    const body = await lyricsGet(url, { Accept: 'application/vnd.api+json' });
    const item = Array.isArray(body && body.included)
      ? body.included.find((x) => x && x.type === 'lyrics')
      : null;
    const a = item && item.attributes;
    if (!a || (a.technicalStatus && a.technicalStatus !== 'OK')) return null;
    const text = typeof a.text === 'string' ? a.text : '';
    const lrc = typeof a.lrcText === 'string' ? a.lrcText : '';
    return text || lrc ? { text, lrc } : null;
  }

  /** v1 (older, still working): `lyrics` = plain text, `subtitles` = LRC. */
  async function fetchLyricsV1(trackId) {
    const url =
      `${API}/tracks/${encodeURIComponent(trackId)}/lyrics` +
      `?countryCode=${encodeURIComponent(lyricsCountry())}&deviceType=BROWSER`;
    const body = await lyricsGet(url, { 'X-Tidal-Token': TOKEN });
    const text = body && typeof body.lyrics === 'string' ? body.lyrics : '';
    const lrc = body && typeof body.subtitles === 'string' ? body.subtitles : '';
    return text || lrc ? { text, lrc } : null;
  }

  /**
   * Fetch one track's raw lyrics: v2 first; v1 only when v2 fails outright (network
   * error, timeout, 5xx or an unreadable reply). A clean "no lyrics" (404, empty
   * list) is NOT retried, and neither are 401/403/429 (the answer would be the
   * same). Resolves null for "no lyrics"; rejects with `err.status` otherwise.
   * @returns {Promise<{text:string,lrc:string}|null>}
   */
  async function fetchTidalLyrics(trackId) {
    try {
      return await fetchLyricsV2(trackId);
    } catch (err) {
      const st = err && err.status;
      if (st === 404) return null;
      if (st === 401 || st === 403 || st === 429 || st === 'login' || st === 'blocked') throw err;
    }
    try {
      return await fetchLyricsV1(trackId);
    } catch (err) {
      if (err && err.status === 404) return null;
      throw err;
    }
  }

  /** One track: fetch, then choose the file (see pickTidalLyrics). */
  async function trackLyrics(t, tier) {
    return pickTidalLyrics(await fetchTidalLyrics(t.id), tier);
  }

  /**
   * Download the entity's lyrics in `tier` ('line'|'static'). Several files become a
   * ZIP; a lone file downloads directly. Tracks with no lyrics are skipped, one
   * failing track never stops the rest, and EVERY outcome ends in a toast. Logs hold
   * counts, ids and status codes only — never lyric text, never the token.
   */
  async function downloadLyrics(model, tier) {
    const tierLabel = { line: 'line-by-line', static: 'static' }[tier];
    try {
      const tracks = model.tracks.filter((t) => t.id);
      if (!tracks.length) return toast('No tracks to fetch lyrics for');
      if (!capturedToken)
        return toast(
          'No Tidal session seen yet. Log in, then reload the page and play or open anything once. ' +
            '(If you only just switched lyrics on, a reload is needed.)',
        );
      toast(`Fetching ${tierLabel} lyrics…`);

      let none = 0;
      let failed = 0;
      let expired = 0;
      let denied = 0;
      let rateLimited = false;
      const settled = await pool(tracks, LYRICS_CONCURRENCY, async (t) => {
        try {
          const lyr = await trackLyrics(t, tier);
          if (!lyr) {
            none++;
            return null;
          }
          return { t, ...lyr };
        } catch (err) {
          failed++;
          const st = err && err.status;
          if (st === 401 || st === 'login') expired++;
          if (st === 403) denied++;
          if (st === 429) rateLimited = true;
          console.warn(`[Tidal] lyrics ${t.id}: ${st || 'error'}`);
          return null;
        }
      });
      const out = settled.filter(Boolean);
      const limitNote = rateLimited ? ' Tidal is rate-limiting — try again shortly.' : '';
      if (!out.length) {
        if (expired) return toast('Tidal session refreshed. Try again in a moment.');
        if (denied && !none)
          return toast(
            "Tidal didn't allow lyrics for this account (a paid subscription is needed).",
          );
        if (failed && !none) return toast(`Lyrics failed for all ${failed} track(s).${limitNote}`);
        return toast(`No lyrics returned for this release (see console for status).${limitNote}`);
      }
      const fellBack = out.some((r) => tier === 'line' && r.kind === 'static');
      const note =
        (fellBack ? ' (some had no timing and were saved as static)' : '') +
        (failed ? ` — ${failed} failed.${limitNote}` : '');

      // Counts only — never lyrics.
      const tally = out.reduce((m, r) => ((m[r.kind] = (m[r.kind] || 0) + 1), m), {});
      console.log(
        `[Tidal] lyrics: ${out.length}/${tracks.length} tracks — ` +
          `line=${tally.line || 0} static=${tally.static || 0}`,
      );

      const files = out.map((r) => ({ name: `${lyricsFileStem(r.t)}.${r.ext}`, text: r.text }));
      const saveFile = (f) =>
        downloadBlob(new Blob([f.text], { type: 'text/plain;charset=utf-8' }), f.name);

      if (files.length === 1) {
        saveFile(files[0]);
        return toast(`Lyrics saved ✓${note}`);
      }
      const tag = tierLabel.replace(/[^a-z]/gi, '');
      let blob;
      try {
        blob = buildStoreZip(files);
      } catch (zipErr) {
        // The synchronous builder should not throw; last resort is single files.
        console.warn(`[Tidal] lyrics: ZIP build failed (${zipErr.message}); saving singly`);
        for (const f of files) saveFile(f);
        return toast(`Lyrics saved as ${files.length} files${note}`);
      }
      console.log(`[Tidal] lyrics: zip ready (${blob.size} bytes), saving`);
      downloadBlob(blob, `${safeName(model.artist)} - ${safeName(model.name)}_Lyrics_${tag}.zip`);
      toast(`Lyrics ZIP saved (${out.length} of ${tracks.length} tracks)${note} ✓`);
    } catch (err) {
      toast(`Lyrics failed: ${err.message}`);
    }
  }

  // -------------------------------------------------------------------------
  //  Section 4 — page detection
  // -------------------------------------------------------------------------

  /** Parse the current Tidal URL into { type, id } or null. Handles
   *  listen.tidal.com/album/<id> and tidal.com/browse/album/<id> (+ /track/). */
  function parsePage() {
    const m = location.pathname.match(/\/(album|track)\/(\d+)/);
    if (!m) return null;
    return { type: m[1], id: m[2] };
  }

  // -------------------------------------------------------------------------
  //  Section 5 — styling
  // -------------------------------------------------------------------------

  function injectStyles() {
    GM_addStyle(`
    .tde-launch { position:fixed; right:16px; bottom:16px; z-index:2147483646;
      background:#000; color:#fff; border:1px solid #333; border-radius:999px; padding:9px 14px;
      font:600 13px system-ui,-apple-system,sans-serif; cursor:pointer; box-shadow:0 3px 12px rgba(0,0,0,.4); }
    .tde-launch:hover { background:#111; }
    .tde-badges { display:inline-flex; flex-wrap:wrap; gap:6px; margin:8px 0; vertical-align:middle; }
    .tde-badge { font:600 11px/1.3 system-ui,sans-serif; padding:3px 8px; border-radius:6px;
      background:rgba(127,127,127,.2); color:inherit; }
    .tde-badge.premium { background:#000; color:#fff; }
    .tde-actions { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; align-items:center; }
    .tde-chip, .tde-btn { cursor:pointer; background:rgba(127,127,127,.16); color:inherit;
      border:1px solid rgba(127,127,127,.3); border-radius:8px; padding:6px 12px;
      font:600 12px/1 system-ui,-apple-system,sans-serif; text-decoration:none; }
    .tde-chip:hover, .tde-btn:hover { background:#000; color:#fff; border-color:#000; }
    .tde-btn.accent { background:#000; color:#fff; border-color:#000; }
    .tde-dd { position:relative; display:inline-block; }
    .tde-dd-menu { display:none; position:absolute; z-index:2147483647; top:calc(100% + 4px); left:0;
      min-width:184px; background:#0a0a0a; color:#f2f2f2; border:1px solid #2a2a2a; border-radius:10px;
      padding:4px; box-shadow:0 12px 34px rgba(0,0,0,.5); }
    .tde-dd.open .tde-dd-menu { display:block; }
    .tde-dd-item { display:block; width:100%; text-align:left; background:none; border:0; color:inherit;
      padding:7px 11px; border-radius:7px; cursor:pointer; white-space:nowrap;
      font:13px system-ui,-apple-system,sans-serif; }
    .tde-dd-item:hover { background:#000; color:#fff; }
    .tde-overlay { position:fixed; inset:0; z-index:2147483647; background:rgba(0,0,0,.6);
      display:flex; align-items:flex-start; justify-content:center; padding:5vh 12px; }
    .tde-panel { width:760px; max-width:96vw; max-height:90vh; overflow:auto; background:#0a0a0a;
      color:#eee; border:1px solid #2a2a2a; border-radius:14px; padding:18px 20px;
      font:14px/1.5 system-ui,-apple-system,sans-serif; box-shadow:0 18px 50px rgba(0,0,0,.7); }
    .tde-panel h2 { margin:0 0 2px; font-size:20px; } .tde-panel h3 { margin:0 0 12px; font-size:14px; color:#9a9a9a; font-weight:500; }
    .tde-row { margin:6px 0; } .tde-row b { color:#9a9a9a; font-weight:600; }
    .tde-mono { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; user-select:all; }
    .tde-table { width:100%; border-collapse:collapse; margin-top:8px; font-size:13px; }
    .tde-table th, .tde-table td { text-align:left; padding:5px 8px; border-bottom:1px solid #1f1f1f; vertical-align:top; }
    .tde-table th { position:sticky; top:0; background:#0a0a0a; color:#9a9a9a; }
    .tde-isrc { cursor:pointer; } .tde-isrc:hover { color:#00c2cb; }
    .tde-close { float:right; background:none; border:0; color:#9a9a9a; font-size:22px; cursor:pointer; line-height:1; }
    .tde-foot { margin-top:10px; font-size:11px; color:#777; }
    @media (prefers-color-scheme: light) {
      .tde-panel { background:#fff; color:#1a1a1a; border-color:#ddd; }
      .tde-dd-menu { background:#fff; color:#1a1a1a; border-color:#ddd; }
      .tde-dd-item:hover { background:#000; color:#fff; }
      .tde-table th { background:#fff; color:#666; } .tde-table th, .tde-table td { border-bottom-color:#eee; }
      .tde-panel h3, .tde-row b, .tde-foot { color:#666; }
    }
  `);
  }

  // -------------------------------------------------------------------------
  //  Section 6 — UI (badges + panel)
  // -------------------------------------------------------------------------

  function renderBadges(badges, cls = 'tde-badges') {
    const wrap = el('div', { class: cls });
    for (const b of badges)
      wrap.append(el('span', { class: `tde-badge${b.premium ? ' premium' : ''}`, text: b.label }));
    return wrap;
  }

  /** Find the album-title heading (robust to Tidal's hashed class names): the
   *  heading whose text matches the entity name, else the first non-empty heading
   *  near the top. */
  function findTitleAnchor(name) {
    const all = [...document.querySelectorAll('h1, h2, [role="heading"]')];
    const main = document.querySelector('main');
    // Scope the title match to <main> so a nav/sidebar/shelf heading can't win.
    const scoped = main ? [...main.querySelectorAll('h1, h2, [role="heading"]')] : all;
    // Shorter, case-insensitive needle — robust to edition suffixes, trailing
    // whitespace and minor title differences between the API name and the
    // rendered heading. Prefer a STARTS-WITH match; only then fall back to a
    // (scoped) CONTAINS match, so a one-word title can't grab a shelf heading.
    const needle = (name || '').trim().toLowerCase().slice(0, 24);
    if (needle) {
      for (const h of scoped) {
        if ((h.textContent || '').trim().toLowerCase().startsWith(needle)) return h;
      }
      for (const h of scoped) {
        if ((h.textContent || '').trim().toLowerCase().includes(needle)) return h;
      }
    }
    // Otherwise the album title is the main <h1>; fall back to any non-empty heading.
    const h1 = (main || document).querySelector('h1');
    if (h1 && (h1.textContent || '').trim()) return h1;
    for (const h of all) if ((h.textContent || '').trim()) return h;
    return null;
  }

  /** Invoke a control's action, surfacing any error — including from a rejected
   *  async action — as a toast, so a failed download can never be silent. */
  function runAction(fn) {
    try {
      Promise.resolve(fn()).catch((err) => toast(`Failed: ${err.message}`));
    } catch (err) {
      toast(`Failed: ${err.message}`);
    }
  }

  /** Generic action control: a single button when there's one option, else a
   *  dropdown (▾) listing them. `opts` is [[label, fn], …]; returns null if empty.
   *  `btnClass` styles the trigger for the header (`tde-chip`) or panel (`tde-btn`).
   *  Shared by the lyrics control (and any other multi-choice action). */
  function ddControl(btnClass, label, title, opts) {
    if (!opts.length) return null;
    if (opts.length === 1) {
      return el('button', {
        class: btnClass,
        text: label,
        title,
        onclick: () => runAction(opts[0][1]),
      });
    }
    const wrap = el('div', { class: 'tde-dd' });
    const trigger = el('button', { class: btnClass, text: `${label} ▾`, title });
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.classList.toggle('open');
    });
    const menu = el('div', { class: 'tde-dd-menu' });
    for (const [lbl, fn] of opts) {
      menu.append(
        el('button', {
          class: 'tde-dd-item',
          text: lbl,
          onclick: (e) => {
            e.stopPropagation();
            wrap.classList.remove('open');
            runAction(fn);
          },
        }),
      );
    }
    wrap.append(trigger, menu);
    return wrap;
  }

  /** Build the "Download Lyrics" dropdown (Line-by-Line / Static; Tidal has no
   *  word timing). Returns null when the feature is switched off. Shown even before
   *  a session was captured: the click then explains what to do (see downloadLyrics). */
  function lyricsControl(model, btnClass) {
    if (!settings.downloadLyrics) return null;
    const opts = [
      ['Line-by-Line Lyrics', () => downloadLyrics(model, 'line')],
      ['Static Lyrics', () => downloadLyrics(model, 'static')],
    ];
    return ddControl(btnClass, 'Download Lyrics', 'Synced (.lrc) or plain (.txt) lyrics', opts);
  }

  function injectHeaderUI(model) {
    const anchor = findTitleAnchor(model.name);
    if (!anchor) return;
    if (
      settings.showFormats &&
      settings.autoBadges &&
      model.badges.length &&
      !document.querySelector('.tde-badges')
    ) {
      anchor.insertAdjacentElement('afterend', renderBadges(model.badges));
    }
    if (document.querySelector('.tde-actions')) return;
    const row = el('div', { class: 'tde-actions' });
    if (settings.showBarcodeIsrc)
      row.append(
        el('button', {
          class: 'tde-chip',
          text: 'Barcode & ISRCs',
          onclick: () => openPanel(model),
        }),
      );
    if (settings.coverArt)
      row.append(
        el('button', {
          class: 'tde-chip',
          text: 'Download cover art',
          onclick: () => downloadCoverArt(model),
        }),
      );
    if (settings.harmonyLookup && model.kind === 'album')
      row.append(
        el('button', { class: 'tde-chip', text: 'Harmony ↗', onclick: () => openHarmony(model) }),
      );
    row.append(lyricsControl(model, 'tde-chip'));
    if (!row.children.length) return;
    (document.querySelector('.tde-badges') || anchor).insertAdjacentElement('afterend', row);
  }

  function openPanel(model) {
    document.querySelector('.tde-overlay')?.remove();
    const panel = el('div', { class: 'tde-panel' });
    const overlay = el('div', { class: 'tde-overlay' }, panel);
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => e.key === 'Escape' && close();
    overlay.addEventListener('click', (e) => e.target === overlay && close());
    document.addEventListener('keydown', onKey);

    panel.append(
      el('button', { class: 'tde-close', text: '×', onclick: close, title: 'Close (Esc)' }),
    );
    panel.append(el('h2', { text: model.name || 'Unknown' }));
    panel.append(el('h3', { text: model.artist || '' }));

    if (settings.showFormats && model.badges.length)
      panel.append(
        el('div', { class: 'tde-row' }, el('b', { text: 'Quality: ' }), renderBadges(model.badges)),
      );

    const fact = (label, value) =>
      value == null || value === ''
        ? null
        : el(
            'div',
            { class: 'tde-row' },
            el('b', { text: `${label}: ` }),
            el('span', { class: 'tde-mono', text: String(value) }),
          );
    if (settings.showBarcodeIsrc) panel.append(fact('Barcode (UPC)', model.upc));
    panel.append(fact('Released', model.releaseDate));
    panel.append(fact('Copyright', model.copyright));

    // --- action buttons ---
    const actions = el('div', { class: 'tde-actions' });
    if (settings.showBarcodeIsrc) {
      const isrcs = model.tracks.map((t) => t.isrc).filter(Boolean);
      if (model.upc)
        actions.append(
          el('button', {
            class: 'tde-btn',
            text: 'Copy barcode',
            onclick: () => copy(model.upc, 'Barcode copied'),
          }),
        );
      if (isrcs.length) {
        actions.append(
          el('button', {
            class: 'tde-btn',
            text: 'Copy all ISRCs',
            onclick: () => copy(isrcs.join('\n'), `${isrcs.length} ISRCs copied`),
          }),
        );
        const magic = el('button', {
          class: 'tde-btn accent',
          text: 'Submit to MagicISRC ↗',
          onclick: () => submitToMagicIsrc(model),
        });
        actions.append(magic);
      }
    }
    if (settings.coverArt)
      actions.append(
        el('button', {
          class: 'tde-btn',
          text: 'Download cover art',
          onclick: () => downloadCoverArt(model),
        }),
      );
    if (settings.harmonyLookup && model.kind === 'album')
      actions.append(
        el('button', {
          class: 'tde-btn',
          text: 'Look up in Harmony ↗',
          onclick: () => openHarmony(model),
        }),
      );
    actions.append(lyricsControl(model, 'tde-btn'));
    actions.append(
      el('button', {
        class: 'tde-btn',
        text: 'Copy as JSON',
        onclick: () => copy(JSON.stringify(model, null, 2), 'JSON copied'),
      }),
    );
    panel.append(actions);

    // --- track table ---
    if (settings.showBarcodeIsrc && model.tracks.length) {
      const multiDisc = model.tracks.some((t) => t.disc !== 1);
      const table = el('table', { class: 'tde-table' });
      const head = el('tr');
      ['#', 'Title', 'Artist', 'ISRC', 'Quality'].forEach((h) =>
        head.append(el('th', { text: h })),
      );
      table.append(el('thead', {}, head));
      const tbody = el('tbody');
      for (const t of model.tracks) {
        const tr = el('tr');
        tr.append(el('td', { text: multiDisc ? `${t.disc}.${t.track}` : String(t.track || '') }));
        tr.append(el('td', { text: t.name }));
        tr.append(el('td', { text: t.artist }));
        tr.append(
          el('td', {
            class: 'tde-mono tde-isrc',
            text: t.isrc || '—',
            title: t.isrc ? 'Click to copy' : '',
            onclick: () => t.isrc && copy(t.isrc, 'ISRC copied'),
          }),
        );
        tr.append(el('td', {}, t.badges.length ? renderBadges(t.badges, 'tde-badges') : '—'));
        tbody.append(tr);
      }
      table.append(tbody);
      panel.append(table);
    }

    // --- credits ---
    if (settings.showCredits && model.credits && model.credits.length) {
      panel.append(el('h3', { text: 'Credits', style: { marginTop: '14px' } }));
      for (const c of model.credits)
        panel.append(
          el(
            'div',
            { class: 'tde-row' },
            el('b', { text: `${c.role}: ` }),
            el('span', { text: c.names.join(', ') }),
          ),
        );
    }

    panel.append(
      el('div', {
        class: 'tde-foot',
        text:
          'Data from Tidal · ISRC/UPC for MusicBrainz & MagicISRC' +
          (settings.downloadLyrics ? ' · Lyrics © their owners, via Tidal, for personal use' : ''),
      }),
    );
    document.body.append(overlay);
  }

  // -------------------------------------------------------------------------
  //  Section 7 — settings menu (live-updating labels)
  // -------------------------------------------------------------------------

  const canRefreshMenu = typeof GM_unregisterMenuCommand === 'function';
  let menuIds = [];
  let menuBuilt = false;

  function addCmd(id, label, onClick) {
    try {
      return GM_registerMenuCommand(label, onClick, { id, autoClose: false });
    } catch {
      return GM_registerMenuCommand(label, onClick) ?? id;
    }
  }
  function rebuildMenu() {
    if (canRefreshMenu) {
      for (const id of menuIds)
        try {
          GM_unregisterMenuCommand(id);
        } catch {
          /* ignore */
        }
    } else if (menuBuilt) return;
    menuIds = buildMenu();
    menuBuilt = true;
  }
  function toggle(key, label) {
    saveSetting(key, !settings[key]);
    rebuildMenu();
    toast(`${label} ${settings[key] ? 'on' : 'off'} — reload to apply`);
  }
  function buildMenu() {
    const on = (v) => (v ? 'on' : 'off');
    return [
      addCmd('showFormats', `Show audio quality: ${on(settings.showFormats)}`, () =>
        toggle('showFormats', 'Audio quality'),
      ),
      addCmd('autoBadges', `Inline quality badges: ${on(settings.autoBadges)}`, () =>
        toggle('autoBadges', 'Inline badges'),
      ),
      addCmd('showBarcodeIsrc', `Show barcode (UPC) & ISRCs: ${on(settings.showBarcodeIsrc)}`, () =>
        toggle('showBarcodeIsrc', 'Barcode & ISRCs'),
      ),
      addCmd('showCredits', `Show credits: ${on(settings.showCredits)}`, () =>
        toggle('showCredits', 'Credits'),
      ),
      addCmd('coverArt', `Download cover art button: ${on(settings.coverArt)}`, () =>
        toggle('coverArt', 'Cover-art button'),
      ),
      addCmd('harmonyLookup', `Integrate Harmony lookup: ${on(settings.harmonyLookup)}`, () =>
        toggle('harmonyLookup', 'Harmony lookup'),
      ),
      addCmd(
        'downloadLyrics',
        `Download Lyrics button (reload to apply): ${on(settings.downloadLyrics)}`,
        () => toggle('downloadLyrics', 'Download Lyrics button'),
      ),
      addCmd('country', `Country code: ${settings.country}`, () => {
        const v = window.prompt('Tidal country code (e.g. US, GB, DE):', settings.country);
        if (v === null) return;
        saveSetting('country', v.trim().toUpperCase() || 'US');
        entityCache.clear();
        rebuildMenu();
        toast(`Country: ${settings.country} — reload to apply`);
      }),
    ];
  }

  // -------------------------------------------------------------------------
  //  Section 8 — bootstrap (launcher + SPA-aware injection)
  // -------------------------------------------------------------------------

  function ensureLauncher() {
    if (document.getElementById('tde-launch')) return;
    const btn = el('button', {
      id: 'tde-launch',
      class: 'tde-launch',
      text: 'Tidal ▾',
      title: 'Tidal Enhancer',
    });
    btn.addEventListener('click', async () => {
      const page = parsePage();
      if (!page) return toast('Open an album or track page first.');
      btn.disabled = true;
      const orig = btn.textContent;
      btn.textContent = 'Tidal …';
      try {
        openPanel(await fetchEntity(page));
      } catch (err) {
        toast(`Failed: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });
    document.body.appendChild(btn);
  }

  let headerUIBusy = false; // serialise attempts so only one fetchEntity runs at a time
  async function maybeHeaderUI() {
    if (headerUIBusy) return;
    const page = parsePage();
    if (!page) return;
    headerUIBusy = true;
    try {
      injectHeaderUI(await fetchEntity(page));
    } catch {
      /* API not ready / failed — launcher still works on demand */
    } finally {
      headerUIBusy = false;
    }
  }

  let lastPath = '';
  let placeStop = null;
  function onRoute() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    // Clear stale inline UI from the previous view.
    document.querySelector('.tde-badges')?.remove();
    document.querySelector('.tde-actions')?.remove();
    ensureLauncher();
    placeHeaderUI();
  }

  /** Place the inline header UI, RETRYING UNTIL IT LANDS. Tidal renders the album
   *  header at very different times across pages — ones with many tracks or
   *  credits render notably later — so the old fixed ~5s retry window left the
   *  badges/buttons missing on those (while the on-demand panel always worked). A
   *  MutationObserver plus a bounded poll keep trying until placed, or ~15s.
   *  fetchEntity is cached and maybeHeaderUI is serialised, so repeated attempts
   *  are cheap. */
  function placeHeaderUI() {
    if (placeStop) placeStop(); // cancel a previous route's attempts
    const page = parsePage();
    const placed = () =>
      document.querySelector('.tde-actions') || document.querySelector('.tde-badges');
    const deadline = Date.now() + 15000; // overall cap (mostly waiting for render)
    let settledAt = 0; // when the model first became available (cached)
    let debounce = null;
    const attempt = () => {
      if (placed() || Date.now() > deadline) return stop();
      // Once the model is cached the header renders quickly — so if nothing has
      // been placed ~3s after the data is ready, there is simply nothing to place
      // here; stop, rather than churn for 15s.
      if (page && entityCache.has(page.id)) {
        if (!settledAt) settledAt = Date.now();
        else if (Date.now() - settledAt > 3000) return stop();
      }
      maybeHeaderUI();
    };
    // Debounce the (very chatty) SPA mutations so attempt() runs at most ~4×/s.
    const schedule = () => {
      if (debounce) return;
      debounce = setTimeout(() => {
        debounce = null;
        attempt();
      }, 250);
    };
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true });
    const poll = setInterval(attempt, 700);
    function stop() {
      obs.disconnect();
      clearInterval(poll);
      if (debounce) clearTimeout(debounce);
      if (placeStop === stop) placeStop = null;
    }
    placeStop = stop;
    attempt();
  }

  function hookHistory(method) {
    const orig = history[method];
    history[method] = function (...args) {
      const r = orig.apply(this, args);
      queueMicrotask(onRoute);
      return r;
    };
  }
  /** Everything that needs the page to exist runs here, at page-ready (the script
   *  itself starts at document-start so the session capture above is early enough). */
  function start() {
    injectStyles();
    hookHistory('pushState');
    hookHistory('replaceState');
    window.addEventListener('popstate', onRoute);
    setInterval(onRoute, 1500);
    // Close any open dropdown (Download Lyrics) when clicking elsewhere on the page.
    document.addEventListener('click', () => {
      document.querySelectorAll('.tde-dd.open').forEach((d) => d.classList.remove('open'));
    });
    rebuildMenu();
    ensureLauncher();
    onRoute();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
