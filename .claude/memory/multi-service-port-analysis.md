---
name: multi-service-port-analysis
description: Feasibility + build plan for porting ITAM Enhancer to 8 music services (Tidal/Deezer/Discogs/Qobuz/Spotify/Amazon/YouTube Music/Pandora). Researched 2026-06-17. Read before building any of them. Full design in GitHub issue #44 (epic).
metadata:
  type: reference
---

Porting ITAM Enhancer (Apple Music) to other services as one userscript per service,
future mega-script with per-provider toggles. 8-agent analysis 2026-06-17. Full epic +
open decisions: **GitHub issue #44**. Per-service issues to follow; lyrics tracked
separately (issue #45 for Apple; per-service lyrics under research). Apple mechanism:
[[itam-enhancer-mechanism]].

## Per-service verdict (feature set F1=formats F2=UPC F3=ISRC F4=per-track F5=credits F6=art F7=motion-art F8=label F9=copy F10=MagicISRC F11=Harmony F12=classical)

- **Tidal** — STRONG. `tidal.com` player. **Public v1 token, CORS-open** (plain fetch
  `api.tidal.com/v1`). Has F1(tier badge)/F2/F3/F4/F5(richest credits)/F6/F8/F9/F10/F11;
  F7 motion (videoCover) partial. **Build first** (slug `tidal`).
- **Deezer** — STRONG. `deezer.com`. **Public `api.deezer.com` (no auth, CORS)** →
  F2/F3/F5/F6/F8 + F9/F10/F11; opt-in internal `gw-light.php` adds F1(lossless flag)+
  richer F5/F4. **Build second** (slug `deezer`) as public-core + try/catch gw-light layer.
- **Discogs** — STRONG but DIFFERENT MODEL (database, not player). `api.discogs.com`
  public no-auth, CORS `*`. F2/F5(rich)/F8/F9/F11 native; F1 = physical/bit-depth text;
  F3/F10 only when ISRCs present; F6 image-auth needs a live probe. **Build third**
  (slug `discogs-enhancer`) — proves the adapter generalises.
- **Qobuz** — MEDIUM, subscriber-only (no anon catalog, every call 401s). Real
  bit-depth/sample-rate F1 + F2/F3/F4/F8; F5 flat credits. Needs in-page token capture
  (bundle app_id + X-User-Auth-Token). Metadata-only — NEVER `getFileUrl`/`request_sig`.
- **Spotify** — MEDIUM, fragile/hostile. `open.spotify.com` (base62 ids). **No format
  data (F1/F4 dead)**. F2/F3/F6(640px cap)/F8/F9/F10/F11 reliable; F5 credits + F7 Canvas
  via internal `api-partner.spotify.com` pathfinder GraphQL (persistedQuery sha256, churns)
  and Canvas protobuf. **CORS-closed → GM_xmlhttpRequest + @connect**. Token: **DO NOT
  re-derive the TOTP** (`get_access_token` is TOTP-gated); instead **monkey-patch
  window.fetch/XHR to capture the player Bearer + client-token** and replay.
- **Amazon Music / YouTube Music / Pandora** — WEAK. Identifier core (UPC/ISRC/credits/
  MagicISRC) absent/locked/unconfirmed; F1 dead. Ship as thin utilities at most (cover-art
  URL-rewrite + Harmony; YTM high-res art; Pandora only ISRC+art+JSON, US/Premium) or
  defer to mega-script toggles after a logged-in probe.

## Shared core to factor out (mega-script)

Provider-agnostic: floating launcher + **body-mounted panel** (reliable, class-name-
independent); inline injector anchored by **heading TEXT** (never CSS class) + MutationObserver;
SPA-nav hook (pushState/replaceState/popstate/path-watch); clipboard helpers; **MagicISRC**
(reuse `lookupMusicBrainzMbid` verbatim); **Harmony** handoff; normalised schema
`{upc, tracks:[{isrc,title,formatTags}], credits, label, copyright, releaseDate, coverUrls}`;
namespaced GM toggle framework (reuse the v1.4.0 [[live-updating-gm-menu]] pattern).
**Per-provider adapter** = only divergent layer: auth/token acquisition, transport choice,
endpoints, parser→schema. Two archetypes: **public-API** (Discogs, Tidal-v1, Deezer-public)
and **token-reuse** (Spotify, Qobuz, YTM, Pandora, Deezer-gw, Tidal-v2).

## Hard rules / risks

- **Metadata-only. NEVER** touch streaming-URL / getFileUrl / manifest signing / DRM on
  any service.
- **Token capture = fetch/XHR header hook** (ride the player's own token); never re-derive
  secrets (Spotify TOTP, Qobuz request_sig).
- **Transport per provider:** CORS-open (Tidal v1, Discogs, Deezer public) → plain fetch;
  CORS-closed (Spotify api.spotify.com) → GM_xmlhttpRequest+@connect; **cookie/CSRF APIs
  (Amazon, Pandora, Deezer gw, YTM InnerTube) REQUIRE same-origin fetch** — GM_xmlhttpRequest
  does NOT attach first-party cookies, so it silently breaks those.
- **Never anchor on obfuscated class names** (all are hashed-class SPAs).
- **Login/tier preconditions** must be stated + shown: Qobuz subscriber-only, Pandora
  US/Premium, Deezer HiFi for lossless, Spotify internal needs login.
- **Per-provider feature-gating mandatory** — hide/grey features a provider can't fulfil so
  gaps read as "unsupported" not "broken". Several go/no-go items need a logged-in in-browser
  DevTools probe before building dependent features.

## Lyrics per service (researched 2026-06-17; Apple feature = issue #45)

Only **Deezer** has true **word-by-word**; four are line-synced; two have none.

- **Deezer — WORD-BY-WORD, strong.** `POST pipe.deezer.com/api` GraphQL `GetLyrics` →
  `synchronizedWordByWordLines` (per-word start/end) + `synchronizedLines` (LRC) + `text`.
  JWT minted same-origin from the user session (free tier OK). The lyrics standout.
- **Tidal — line-synced, strong.** `GET listen.tidal.com/v1/tracks/{id}/lyrics?countryCode=&deviceType=BROWSER`
  → `subtitles` (ready LRC) + `lyrics` (plain). Bearer, GM_xhr+@connect. (Provider = Musixmatch, not LyricFind.)
- **Spotify — line-synced, medium.** `spclient.wg.spotify.com/color-lyrics/v2/track/{id}` (Musixmatch);
  `syllables[]` present but EMPTY → no word tier. Bearer+client-token via fetch/XHR hook, GM_xhr+@connect.
- **YouTube Music — line-synced, medium.** InnerTube next→browse lyrics; SAPISIDHASH **same-origin**.
- **Amazon Music — line-synced, weak.** X-Ray (Musixmatch); cookie/CSRF internal → **same-origin fetch** required.
- **Pandora — static-only, weak.** LyricFind; cookie/CSRF same-origin; US-gated.
- **Qobuz — NONE** (no lyrics provider). **Discogs — NONE** (DB; guidelines forbid full lyrics).

**Shared lyrics core:** one internal model `{lines:[{startMs?,endMs?,text,words?:[{startMs,endMs,text}]}], meta}`,
with emitters (line-LRC, word-LRC/A2 only when `words[]`, plain `.txt`), a TTML parser (Apple), and
the ZIP packager using `<Disc> - <Track> - <Title>.<ext>` naming, plus the availability-gated dropdown
(hide button when capability set empty). **Transport split (same as core):** header-auth hosts
(Tidal, Deezer-pipe, Spotify spclient) → GM_xhr+@connect; cookie/CSRF (Amazon, Pandora, YTM,
Deezer JWT-mint) → same-origin fetch. All lyrics are licensed (Musixmatch/LyricFind) → personal-use
opt-in + caveat, no redistribution. Build order: Deezer+Tidal first, Spotify+YTM next, Amazon+Pandora
opt-in static, skip Qobuz+Discogs. Per-service issues: #46–#53.
