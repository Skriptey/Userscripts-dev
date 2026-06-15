// ==UserScript==
// @name          ITAM Enhancer
// @namespace     https://github.com/Skriptey/Userscripts
// @version       1.0.0
// @description   iTunes/Apple Music Enhancer — shows available audio formats, plus barcodes (UPC) and per-track ISRCs, with one-click copy and a MagicISRC link, on music.apple.com pages.
// @author        Skriptey
// @license       GPL-3.0-or-later
// @match         https://music.apple.com/*
// @exclude-match https://music.apple.com/includes/commerce/fetch-proxy.html
// @run-at        document-idle
// @grant         unsafeWindow
// @grant         GM_xmlhttpRequest
// @grant         GM_addStyle
// @grant         GM_setClipboard
// @grant         GM_registerMenuCommand
// @grant         GM_getValue
// @grant         GM_setValue
// @grant         GM_notification
// @connect       amp-api.music.apple.com
// @icon          https://music.apple.com/assets/favicon/favicon-180-f10a76334177ea08c0b3b35b0269fe16.png
// @homepageURL   https://github.com/Skriptey/Userscripts/tree/main/scripts/ITAMenhancer
// @supportURL    https://github.com/Skriptey/Userscripts/issues
// @downloadURL   https://skriptey.github.io/Userscripts/ITAMenhancer/ITAMenhancer.user.js
// @updateURL     https://skriptey.github.io/Userscripts/ITAMenhancer/ITAMenhancer.user.js
// ==/UserScript==

// SPDX-License-Identifier: GPL-3.0-or-later
//
// ATTRIBUTION / PRIOR ART
// -----------------------
// This is an ORIGINAL implementation. No code was copied from the scripts below —
// they are credited as the inspiration for the features and for the (public,
// unprotectable) techniques used. Both are unlicensed (all rights reserved), so
// their code is deliberately NOT reused here:
//   • "Apple Music Formats" by uh wot —
//       https://gist.github.com/uhwot/1b97f5b806fdf1424377ddb86446d912
//       (itself based on bunnykek/AppleMusic-Formats-Extension)
//   • "Apple Music Barcodes/ISRCs" by ToadKing —
//       https://github.com/ToadKing/apple-music-barcode-isrc
// The "Submit to MagicISRC" link points at kepstin's MagicISRC —
//   https://magicisrc.kepstin.ca/
//
// ===========================================================================
//  ITAM Enhancer — how it works (verified live against amp-api 2026-06-15)
// ===========================================================================
//
//  Apple Music's web player calls Apple's catalog API (amp-api.music.apple.com)
//  using two tokens, and ITAM Enhancer reuses the player's NATIVE tokens (it
//  never asks you to log in or paste anything):
//
//    • Developer token (Authorization: Bearer …) — ALWAYS required; identifies
//      the app. This is the MusicKit JWT (iss "AMPWebPlay", ES256). On its own it
//      is enough for public catalog data (formats, UPC, ISRC).
//    • Music-User-Token (Media-User-Token: …) — OPTIONAL; the logged-in user's
//      session. We send it WHEN AVAILABLE so account/region/library-gated content
//      resolves too. Not logged in → we simply omit it (anonymous catalog is the
//      fallback). It never replaces the developer token; it's sent alongside it.
//
//  1. TOKENS — getDevToken() returns the developer token, preferring: (a) a
//     cached copy still valid by its JWT `exp`; (b) the live
//     `MusicKit.getInstance().developerToken`; (c) scraping the app bundle
//     (`/assets/index~*.js`, a `script[crossorigin]`) for the JWT. The token is
//     cached keyed by its own expiry, so the heavy bundle fetch is rare.
//     getUserToken() reads the Music-User-Token from the live MusicKit instance,
//     falling back to the `media-user-token` cookie; null when logged out.
//  2. DATA — for an album/song/music-video page we GET
//     `https://amp-api.music.apple.com/v1/catalog/<cc>/<type>s/<id>?include=tracks`
//     with `Authorization: Bearer <dev>` (+ `Media-User-Token` if present) and
//     `Origin: https://music.apple.com`, via GM_xmlhttpRequest (cross-origin and
//     lets us set Origin). The single response carries `attributes.audioTraits`
//     (formats), `attributes.upc` (barcode), `relationships.tracks.data[]
//     .attributes.isrc`, plus label/copyright/dates/Mastered-for-iTunes.
//  3. UI — a floating "ITAM ▾" launcher opens a details panel (formats, barcode,
//     metadata, a track table with ISRCs, one-click copy, a MagicISRC link, and
//     "export JSON"). Optionally, format badges are injected inline near the
//     album title. Apple Music is a single-page app, so a route observer re-runs
//     the badge logic on navigation. Each feature set — "Show audio formats" and
//     "Show barcodes (UPC) & ISRCs" — is independently toggleable from the
//     userscript manager's menu (GM_registerMenuCommand), and the panel/badges
//     render only the enabled sets.
//
//  Apple Music's DOM class names are volatile (hashed Svelte classes), so the
//  reliable UI lives in our own panel (mounted on document.body); inline badge
//  placement is best-effort (anchored to the heading whose text matches the
//  album name) and degrades gracefully if the layout changes.
//
//  This script ships verbatim (no build step). Keep these comments accurate when
//  you edit it — see the repo standing task on annotations.
// ===========================================================================

(function () {
  'use strict';

  // Belt-and-braces guard: the manager's @exclude-match plus an explicit check
  // for Apple Music's commerce iframe (same origin) so we don't run twice.
  if (location.pathname === '/includes/commerce/fetch-proxy.html') return;
  if (window.__itamEnhancer_loaded) return;
  window.__itamEnhancer_loaded = true;

  // -------------------------------------------------------------------------
  //  Section 1 — constants & settings
  // -------------------------------------------------------------------------

  const API_BASE = 'https://amp-api.music.apple.com';
  const TOKEN_KEY = 'am_dev_token'; // GM-storage key for the cached {token, exp}

  // Entity page types we support (numeric id; the catalog endpoint returns the
  // fields we need). Playlists/artists are intentionally excluded.
  const SUPPORTED_TYPES = new Set(['album', 'song', 'music-video']);

  // audioTraits value → human label. Unknown traits are title-cased as a fallback;
  // "premium" traits get the accent badge, the rest are shown muted.
  const FORMAT_LABELS = {
    lossless: 'Lossless',
    'hi-res-lossless': 'Hi-Res Lossless',
    atmos: 'Dolby Atmos',
    spatial: 'Spatial Audio',
    surround: 'Surround',
    'lossy-stereo': 'Stereo',
  };
  const PREMIUM_TRAITS = new Set(['lossless', 'hi-res-lossless', 'atmos', 'spatial', 'surround']);

  const DEFAULTS = {
    showFormats: true, // FEATURE: audio-format badges (inline + in the panel)
    showBarcodeIsrc: true, // FEATURE: barcode (UPC) + per-track ISRCs (in the panel)
    autoBadges: true, // sub-option of showFormats: also inject badges inline near the title
    locale: '', // optional Apple Music locale (e.g. "en-US"); '' = storefront default
  };
  const settings = loadSettings();

  function loadSettings() {
    const s = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) {
      try {
        const v = GM_getValue(k, undefined);
        if (v !== undefined && v !== null) s[k] = v;
      } catch {
        /* GM storage unavailable — keep defaults */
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

  // In-memory cache of parsed entities for this page session, keyed by id, so
  // re-opening the panel / re-injecting badges doesn't re-hit the API.
  const entityCache = new Map();

  // -------------------------------------------------------------------------
  //  Section 2 — small utilities
  // -------------------------------------------------------------------------

  const nowSec = () => Math.floor(Date.now() / 1000);

  /** Tiny hyperscript helper. Always uses textContent — never innerHTML — so
   *  API-sourced strings can't become an HTML/JS injection sink. */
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
      GM_notification({ title: 'ITAM Enhancer', text, silent: true, timeout: 2500 });
    } catch {
      /* ignore */
    }
  }

  /** Copy text to the clipboard and confirm. */
  function copy(text, label) {
    try {
      GM_setClipboard(String(text ?? ''));
      toast(`${label || 'Copied'} ✓`);
    } catch {
      toast('Copy failed');
    }
  }

  /** Decode a JWT header/payload (base64url JSON), or null. */
  function jwtPart(token, index) {
    try {
      const part = token.split('.')[index].replace(/-/g, '+').replace(/_/g, '/');
      const pad = '='.repeat((4 - (part.length % 4)) % 4);
      return JSON.parse(atob(part + pad));
    } catch {
      return null;
    }
  }
  const jwtHeader = (t) => jwtPart(t, 0);
  const jwtPayload = (t) => jwtPart(t, 1);

  /** Map an audioTraits array to display badges [{label, premium}]. */
  function formatBadges(traits) {
    return (traits || []).map((t) => ({
      label:
        FORMAT_LABELS[t] ||
        t.replace(/(^|[-_])(\w)/g, (_, s, c) => (s ? ' ' : '') + c.toUpperCase()),
      premium: PREMIUM_TRAITS.has(t),
    }));
  }

  // -------------------------------------------------------------------------
  //  Section 3 — token capture (reuse the player's native tokens)
  // -------------------------------------------------------------------------

  /** Read the live developer token from the page's MusicKit instance, if any. */
  function readMusicKitDevToken() {
    try {
      const mk = unsafeWindow.MusicKit;
      const inst = mk && typeof mk.getInstance === 'function' ? mk.getInstance() : null;
      return (inst && inst.developerToken) || null;
    } catch {
      return null; // not configured yet / sandboxed away
    }
  }

  /** Fallback: scrape the developer token (a JWT) out of the app bundle, which
   *  is a same-origin `script[crossorigin]`. Prefer the AMPWebPlay/ES256 token. */
  async function scrapeBundleToken() {
    const scriptEl =
      document.querySelector('script[crossorigin][src*="/assets/index"]') ||
      document.querySelector('script[crossorigin][src]');
    if (!scriptEl) return null;
    const src = new URL(scriptEl.getAttribute('src'), location.origin).href;
    let text;
    try {
      text = await (await fetch(src, { credentials: 'omit' })).text();
    } catch {
      return null;
    }
    const candidates = [
      ...text.matchAll(/eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}/g),
    ].map((m) => m[0]);
    for (const t of candidates) {
      const p = jwtPayload(t);
      if (p && (p.iss === 'AMPWebPlay' || jwtHeader(t)?.alg === 'ES256')) return t;
    }
    return candidates[0] || null;
  }

  /** Developer token (required): valid cache → live MusicKit → bundle scrape.
   *  Cached keyed by the token's own JWT expiry. */
  async function getDevToken() {
    try {
      const cached = GM_getValue(TOKEN_KEY, null);
      if (cached && cached.token && cached.exp - nowSec() > 300) return cached.token;
    } catch {
      /* ignore */
    }
    let token = readMusicKitDevToken();
    if (!token) token = await scrapeBundleToken();
    if (!token) throw new Error('could not obtain the Apple Music developer token');
    try {
      GM_setValue(TOKEN_KEY, { token, exp: jwtPayload(token)?.exp || nowSec() + 3600 });
    } catch {
      /* ignore */
    }
    return token;
  }

  /** Music-User-Token (optional): live MusicKit instance → `media-user-token`
   *  cookie. Returns null when the user isn't logged in (anonymous catalog). */
  function getUserToken() {
    try {
      const inst = unsafeWindow.MusicKit?.getInstance?.();
      if (inst && inst.musicUserToken) return inst.musicUserToken;
    } catch {
      /* not authorised / sandboxed */
    }
    const m = document.cookie.match(/(?:^|;\s*)media-user-token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // -------------------------------------------------------------------------
  //  Section 4 — Apple Music catalog API
  // -------------------------------------------------------------------------

  /** GET an amp-api path → parsed JSON. GM_xmlhttpRequest lets us set Origin and
   *  bypass page CORS; we add Media-User-Token when the user is logged in. */
  function apiGet(path, devToken, userToken) {
    const headers = { Authorization: `Bearer ${devToken}`, Origin: 'https://music.apple.com' };
    if (userToken) headers['Media-User-Token'] = userToken;
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url: API_BASE + path,
        headers,
        onload: (res) => {
          if (res.status < 200 || res.status >= 300)
            return reject(new Error(`API HTTP ${res.status}`));
          try {
            resolve(JSON.parse(res.responseText));
          } catch {
            reject(new Error('API returned non-JSON'));
          }
        },
        onerror: () => reject(new Error('network error')),
        ontimeout: () => reject(new Error('timeout')),
      });
    });
  }

  /** Fetch + normalise one entity (album/song/music-video) into a flat model. */
  async function fetchEntity(page) {
    if (entityCache.has(page.id)) return entityCache.get(page.id);
    const devToken = await getDevToken();
    const userToken = getUserToken(); // may be null (logged out)
    const plural = page.type + 's'; // album→albums, song→songs, music-video→music-videos
    const params = new URLSearchParams();
    if (page.type === 'album') params.set('include', 'tracks');
    if (settings.locale) params.set('l', settings.locale);
    const qs = params.toString() ? `?${params}` : '';
    const json = await apiGet(
      `/v1/catalog/${page.country}/${plural}/${page.id}${qs}`,
      devToken,
      userToken,
    );
    const model = parseEntity(json, page.type);
    if (!model) throw new Error('unexpected API response shape');
    model.loggedIn = !!userToken;
    entityCache.set(page.id, model);
    return model;
  }

  /** Turn an amp-api response into { kind, name, artist, …, tracks: [...] }. */
  function parseEntity(json, type) {
    const data = json && Array.isArray(json.data) ? json.data[0] : null;
    if (!data || !data.attributes) return null;
    const a = data.attributes;

    const model = {
      kind: type,
      name: a.name || '',
      artist: a.artistName || '',
      releaseDate: a.releaseDate || '',
      label: a.recordLabel,
      copyright: a.copyright,
      upc: a.upc,
      masteredForItunes: a.isMasteredForItunes,
      formats: formatBadges(a.audioTraits),
      tracks: [],
    };

    if (type === 'album') {
      const trackData = data.relationships?.tracks?.data || [];
      model.tracks = trackData
        .filter((t) => t && t.attributes)
        .map((t) => ({
          disc: t.attributes.discNumber || 1,
          track: t.attributes.trackNumber || 0,
          name: t.attributes.name || '',
          artist: t.attributes.artistName || '',
          composer: t.attributes.composerName,
          isrc: t.attributes.isrc || '',
          releaseDate: t.attributes.releaseDate || '',
        }));
    } else {
      // song / music-video: a single "track" carrying its own ISRC.
      model.tracks = [
        {
          disc: 1,
          track: 1,
          name: a.name || '',
          artist: a.artistName || '',
          isrc: a.isrc || '',
          releaseDate: a.releaseDate || '',
        },
      ];
    }
    return model;
  }

  // -------------------------------------------------------------------------
  //  Section 5 — page detection
  // -------------------------------------------------------------------------

  /** Parse the current Apple Music URL into { country, type, id } or null. */
  function parsePage() {
    const parts = location.pathname.split('/').filter(Boolean); // [cc, type, slug, id]
    const country = parts[0];
    const type = parts[1];
    const id = parts.reverse().find((p) => /^\d+$/.test(p)); // last numeric segment
    if (!country || !type || !id || !SUPPORTED_TYPES.has(type)) return null;
    return { country, type, id };
  }

  // -------------------------------------------------------------------------
  //  Section 6 — styling
  // -------------------------------------------------------------------------

  GM_addStyle(`
    .itam-launch { position:fixed; right:16px; bottom:16px; z-index:2147483646;
      background:#fa2d48; color:#fff; border:0; border-radius:999px; padding:9px 14px;
      font:600 13px system-ui,-apple-system,sans-serif; cursor:pointer;
      box-shadow:0 3px 12px rgba(0,0,0,.35); }
    .itam-launch:hover { filter:brightness(1.08); }
    .itam-launch:disabled { opacity:.6; cursor:default; }
    .itam-badges { display:inline-flex; flex-wrap:wrap; gap:6px; margin:8px 0; vertical-align:middle; }
    .itam-badge { font:600 11px/1.3 system-ui,sans-serif; padding:3px 8px; border-radius:6px;
      background:rgba(127,127,127,.2); color:inherit; }
    .itam-badge.premium { background:#fa2d48; color:#fff; }
    .itam-overlay { position:fixed; inset:0; z-index:2147483647; background:rgba(0,0,0,.55);
      display:flex; align-items:flex-start; justify-content:center; padding:5vh 12px; }
    .itam-panel { width:760px; max-width:96vw; max-height:90vh; overflow:auto;
      background:#1c1c1e; color:#f2f2f7; border:1px solid #3a3a3c; border-radius:14px;
      padding:18px 20px; font:14px/1.5 system-ui,-apple-system,sans-serif;
      box-shadow:0 18px 50px rgba(0,0,0,.6); }
    .itam-panel h2 { margin:0 0 2px; font-size:20px; }
    .itam-panel h3 { margin:0 0 12px; font-size:14px; font-weight:500; color:#aeaeb2; }
    .itam-row { margin:6px 0; }
    .itam-row b { color:#aeaeb2; font-weight:600; }
    .itam-mono { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; user-select:all; }
    .itam-actions { display:flex; flex-wrap:wrap; gap:8px; margin:12px 0; }
    .itam-btn { background:#2c2c2e; color:#f2f2f7; border:1px solid #48484a; border-radius:8px;
      padding:6px 11px; font:13px system-ui,sans-serif; cursor:pointer; text-decoration:none; }
    .itam-btn:hover { background:#3a3a3c; }
    .itam-btn.accent { background:#fa2d48; border-color:#fa2d48; color:#fff; }
    .itam-table { width:100%; border-collapse:collapse; margin-top:8px; font-size:13px; }
    .itam-table th, .itam-table td { text-align:left; padding:5px 8px; border-bottom:1px solid #2c2c2e; vertical-align:top; }
    .itam-table th { position:sticky; top:0; background:#1c1c1e; color:#aeaeb2; }
    .itam-isrc { cursor:pointer; }
    .itam-isrc:hover { color:#fa2d48; }
    .itam-close { float:right; background:none; border:0; color:#aeaeb2; font-size:22px; cursor:pointer; line-height:1; }
    .itam-foot { margin-top:10px; font-size:11px; color:#8e8e93; }
    @media (prefers-color-scheme: light) {
      .itam-panel { background:#fff; color:#1c1c1e; border-color:#d1d1d6; }
      .itam-panel h3 { color:#6c6c70; }
      .itam-row b { color:#6c6c70; }
      .itam-btn { background:#f2f2f7; color:#1c1c1e; border-color:#d1d1d6; }
      .itam-btn:hover { background:#e5e5ea; }
      .itam-table th { background:#fff; color:#6c6c70; }
      .itam-table th, .itam-table td { border-bottom-color:#e5e5ea; }
    }
  `);

  // -------------------------------------------------------------------------
  //  Section 7 — UI: format badges + details panel
  // -------------------------------------------------------------------------

  function renderBadges(formats) {
    const wrap = el('div', { class: 'itam-badges' });
    for (const f of formats) {
      wrap.append(el('span', { class: `itam-badge${f.premium ? ' premium' : ''}`, text: f.label }));
    }
    return wrap;
  }

  /** Best-effort: inject format badges next to the album title. Anchors to the
   *  heading whose text matches the album name (robust to class-name churn). */
  function injectBadges(model) {
    if (!settings.showFormats || !settings.autoBadges || !model.formats.length) return;
    if (document.querySelector('.itam-badges')) return; // already shown for this view
    let anchor = null;
    for (const h of document.querySelectorAll('h1, h2, [role="heading"]')) {
      const text = (h.textContent || '').trim();
      if (model.name && text.startsWith(model.name.trim().slice(0, 40))) {
        anchor = h;
        break;
      }
    }
    if (!anchor) return; // couldn't place inline — the panel still lists formats
    anchor.insertAdjacentElement('afterend', renderBadges(model.formats));
  }

  /** Open the details panel for a parsed entity model. */
  function openPanel(model) {
    document.querySelector('.itam-overlay')?.remove();

    const panel = el('div', { class: 'itam-panel' });
    const overlay = el('div', { class: 'itam-overlay' }, panel);

    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', onKey);

    panel.append(
      el('button', { class: 'itam-close', text: '×', onclick: close, title: 'Close (Esc)' }),
    );
    panel.append(el('h2', { text: model.name || 'Unknown' }));
    panel.append(el('h3', { text: model.artist || '' }));

    if (settings.showFormats && model.formats.length) {
      panel.append(
        el(
          'div',
          { class: 'itam-row' },
          el('b', { text: 'Formats: ' }),
          renderBadges(model.formats),
        ),
      );
    }

    const fact = (label, value) =>
      value == null || value === ''
        ? null
        : el(
            'div',
            { class: 'itam-row' },
            el('b', { text: `${label}: ` }),
            el('span', { class: 'itam-mono', text: String(value) }),
          );
    if (settings.showBarcodeIsrc) panel.append(fact('Barcode (UPC)', model.upc));
    panel.append(fact('Label', model.label));
    panel.append(fact('Released', model.releaseDate));
    panel.append(fact('Copyright', model.copyright));
    if (model.masteredForItunes != null) {
      panel.append(fact('Mastered for iTunes', model.masteredForItunes ? 'Yes' : 'No'));
    }

    // --- action buttons (barcode/ISRC actions only when that feature is on) --
    const actions = el('div', { class: 'itam-actions' });
    if (settings.showBarcodeIsrc) {
      const isrcs = model.tracks.map((t) => t.isrc).filter(Boolean);
      const magicUrl =
        'https://magicisrc.kepstin.ca/?' +
        isrcs.map((c, i) => `isrc${i + 1}=${encodeURIComponent(c)}`).join('&');
      if (model.upc) {
        actions.append(
          el('button', {
            class: 'itam-btn',
            text: 'Copy barcode',
            onclick: () => copy(model.upc, 'Barcode copied'),
          }),
        );
      }
      if (isrcs.length) {
        actions.append(
          el('button', {
            class: 'itam-btn',
            text: 'Copy all ISRCs',
            onclick: () => copy(isrcs.join('\n'), `${isrcs.length} ISRCs copied`),
          }),
        );
        const magic = el('a', {
          class: 'itam-btn accent',
          text: 'Submit to MagicISRC ↗',
          href: magicUrl,
          target: '_blank',
          rel: 'noopener',
        });
        // Apple Music intercepts in-page link clicks; open the new tab explicitly.
        magic.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          window.open(magicUrl, '_blank', 'noopener');
        });
        actions.append(magic);
      }
    }
    actions.append(
      el('button', {
        class: 'itam-btn',
        text: 'Copy as JSON',
        onclick: () => copy(JSON.stringify(model, null, 2), 'JSON copied'),
      }),
    );
    panel.append(actions);

    // --- track table with ISRCs (only when that feature is on) -----------
    if (settings.showBarcodeIsrc && model.tracks.length) {
      const multiDisc = model.tracks.some((t) => t.disc !== 1);
      const hasComposer = model.tracks.some((t) => t.composer);
      const table = el('table', { class: 'itam-table' });
      const headRow = el('tr');
      ['#', 'Title', 'Artist', ...(hasComposer ? ['Composer'] : []), 'ISRC'].forEach((h) =>
        headRow.append(el('th', { text: h })),
      );
      table.append(el('thead', {}, headRow));
      const tbody = el('tbody');
      for (const t of model.tracks) {
        const tr = el('tr');
        tr.append(el('td', { text: multiDisc ? `${t.disc}.${t.track}` : String(t.track || '') }));
        tr.append(el('td', { text: t.name }));
        tr.append(el('td', { text: t.artist }));
        if (hasComposer) tr.append(el('td', { text: t.composer || '' }));
        tr.append(
          el('td', {
            class: 'itam-mono itam-isrc',
            text: t.isrc || '—',
            title: t.isrc ? 'Click to copy' : '',
            onclick: () => t.isrc && copy(t.isrc, 'ISRC copied'),
          }),
        );
        tbody.append(tr);
      }
      table.append(tbody);
      panel.append(table);
    }

    panel.append(
      el('div', {
        class: 'itam-foot',
        text: `Session: ${model.loggedIn ? 'logged in (user token sent)' : 'anonymous (catalog only)'} · data from Apple Music`,
      }),
    );

    document.body.append(overlay);
  }

  // -------------------------------------------------------------------------
  //  Section 8 — settings menu
  // -------------------------------------------------------------------------

  function registerMenu() {
    // Feature toggles (standard userscript-manager menu commands).
    GM_registerMenuCommand(`Show audio formats: ${settings.showFormats ? 'on' : 'off'}`, () => {
      saveSetting('showFormats', !settings.showFormats);
      toast(`Audio formats ${settings.showFormats ? 'on' : 'off'} (reload to apply)`);
    });
    GM_registerMenuCommand(
      `Show barcodes (UPC) & ISRCs: ${settings.showBarcodeIsrc ? 'on' : 'off'}`,
      () => {
        saveSetting('showBarcodeIsrc', !settings.showBarcodeIsrc);
        toast(`Barcodes & ISRCs ${settings.showBarcodeIsrc ? 'on' : 'off'} (reload to apply)`);
      },
    );
    GM_registerMenuCommand(`Inline format badges: ${settings.autoBadges ? 'on' : 'off'}`, () => {
      saveSetting('autoBadges', !settings.autoBadges);
      toast(
        `Inline badges ${settings.autoBadges ? 'on' : 'off'} (needs "Show audio formats"; reload)`,
      );
    });
    GM_registerMenuCommand(
      `Locale override (current: ${settings.locale || 'storefront default'})`,
      () => {
        const v = window.prompt(
          'Apple Music locale (e.g. en-US, ja-JP) — blank = storefront default:',
          settings.locale,
        );
        if (v !== null) saveSetting('locale', v.trim());
      },
    );
    GM_registerMenuCommand('Clear cached Apple Music token', () => {
      try {
        GM_setValue(TOKEN_KEY, null);
      } catch {
        /* ignore */
      }
      toast('Token cache cleared');
    });
  }

  // -------------------------------------------------------------------------
  //  Section 9 — bootstrap (launcher + SPA-aware badge injection)
  // -------------------------------------------------------------------------

  /** Ensure the floating launcher exists; clicking it loads + opens the panel. */
  function ensureLauncher() {
    if (document.getElementById('itam-launch')) return;
    const btn = el('button', {
      id: 'itam-launch',
      class: 'itam-launch',
      text: 'ITAM ▾',
      title: 'ITAM Enhancer — formats, barcode & ISRCs',
    });
    btn.addEventListener('click', async () => {
      const page = parsePage();
      if (!page) return toast('Open an album, song, or music-video page first.');
      btn.disabled = true;
      const original = btn.textContent;
      btn.textContent = 'ITAM …';
      try {
        openPanel(await fetchEntity(page));
      } catch (err) {
        toast(`Failed: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
    document.body.appendChild(btn);
  }

  /** On an album page, fetch (cached) and inject inline format badges. */
  async function maybeBadges() {
    if (!settings.showFormats || !settings.autoBadges) return;
    const page = parsePage();
    if (!page || page.type !== 'album') return;
    try {
      injectBadges(await fetchEntity(page));
    } catch {
      /* token/API not ready or failed — launcher still works on demand */
    }
  }

  /** Run on initial load and on every SPA route change. */
  let lastPath = '';
  function onRoute() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    document.querySelector('.itam-badges')?.remove(); // clear stale badges from the previous view
    ensureLauncher();
    // The new view renders asynchronously; retry badge placement a few times.
    let tries = 0;
    const tick = setInterval(() => {
      maybeBadges();
      if (document.querySelector('.itam-badges') || ++tries > 8) clearInterval(tick);
    }, 600);
  }

  // Apple Music navigates via the History API; observe pushState/replaceState
  // and popstate, with a low-frequency poll as a safety net.
  function hookHistory(method) {
    const orig = history[method];
    history[method] = function (...args) {
      const r = orig.apply(this, args);
      queueMicrotask(onRoute);
      return r;
    };
  }
  hookHistory('pushState');
  hookHistory('replaceState');
  window.addEventListener('popstate', onRoute);
  setInterval(onRoute, 1500);

  registerMenu();
  ensureLauncher();
  onRoute();
})();
