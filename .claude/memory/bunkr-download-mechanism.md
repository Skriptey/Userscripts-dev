---
name: bunkr-download-mechanism
description: How BunkerDL resolves Bunkr downloads (advanced-view manifest + apidl _001_v2 + XOR + get.bunkrr.su referer) — read before fixing BunkerDL.
metadata:
  type: reference
---

How the **BunkerDL** userscript (`scripts/BunkerDL/`) gets files off Bunkr.
**Verified live against bunkr.cr on 2026-06-14** (curl + Node); mirrors
[gallery-dl](https://github.com/mikf/gallery-dl/blob/master/gallery_dl/extractor/bunkr.py)'s
Bunkr extractor. Bunkr changes this often. Public/technical info only.

1. **Manifest is on the ADVANCED VIEW, not the default page.** The default
   `/a/<id>` page renders only a paginated subset (~101 links) and does NOT
   populate `window.albumFiles`. The complete list is on `/a/<id>?advanced=1` as
   `window.albumFiles = [{ id, original (filename), slug, name, type, extension,
size, timestamp, thumbnail, cdnEndpoint }, …]`. **Keys are UNQUOTED and
   numbers have surrounding spaces** (`id:  3751748 ,`); `timestamp` is a STRING
   date, not unix. So BunkerDL fetches `?advanced=1` (this is the "Advanced View"
   step, done in the background) and parses it. Album title = `og:title`.
   Confirmed: a 1389-file album parsed to exactly 1389 items (93.7 GiB).
2. **Resolve real URL per file.** `POST https://apidl.bunkr.ru/api/_001_v2`,
   body `{ "id": "<id>" }` — **id MUST be a string; a numeric id → HTTP 400
   "Invalid JSON payload"**. Headers `Referer: https://get.bunkrr.su/file/<id>`,
   `Origin: https://get.bunkrr.su`. Response: `{ encrypted:true, timestamp, url }`
   (manifest `id` == the file page's `data-file-id`). Legacy `/api/vs` is 404.
3. **Decrypt.** `key = "SECRET_KEY_" + Math.floor(apiResponse.timestamp/3600)`
   (the API's timestamp, NOT the manifest's); real URL = base64-decode(url) then
   cyclic byte-XOR with the key, UTF-8. → e.g. `https://c5bu-b.cdn.cr/<file>`.
4. **Download the media.** GET the decrypted URL with header
   `Referer: https://get.bunkrr.su/file/<id>` — **without it the CDN returns
   `403 {"error":"forbidden"}`**. Must use `GM_xmlhttpRequest` (can set Referer;
   `fetch` cannot). Media host is currently `*.cdn.cr` (rotating subdomain). NB:
   the CDN appears to block datacenter IPs (resolution works from anywhere, but
   the media GET 403s from cloud IPs even with the right referer — works from a
   residential browser, which is where the userscript runs).

**@connect:** apidl on `bunkr.ru`, album HTML on the bunkr TLDs, media on
`cdn.cr`, plus `balbums.st`. **No `@connect *`** — scoped on purpose. On a hard
download failure BunkerDL logs the media host so a future CDN-domain change is
diagnosable. Targeting: `@include` regex matches all Bunkr TLDs/subdomains for
`/a/` and `/f//v//i//d/` paths; explicit per-domain `@match` lines are a fallback
for managers that down-rank `@include`; `boot()` path-gates before injecting.

**Script behaviours (v1.2.0):** filenames are decoded via `decodeFileName`
(Bunkr uses `+` and `%20`/`%xx` for spaces) before zipping/saving. Downloads use
a worker pool (`concurrency` setting, 1–8) but ZIP packing is serialized via a
promise chain. Each download is size-verified against the manifest (`< expected`
→ retry). **Resume**: completed file ids + next ZIP part are persisted under
`GM` key `resume:<\/a\/id path>`, committed only after a ZIP is actually saved;
cleared on a clean full run; "Clear resume data" wipes all `resume:*`. Single
file pages (`/f/` etc.) use `setupBunkrFile` → reads `[data-file-id]` →
`downloadSingleFile` (no ZIP). Optional `useGmDownload` saves via `GM_download`
(no per-file dialog) with an `<a download>` fallback.

**Per-item buttons (v1.3.0):** the album grid (`div.theItem`, overlay
`<a href="/f/<encoded-slug>">`, `.theName`/`.theSize`) carries NO file id, so
`setupAlbumItemButtons` adds a `.bdl-item-btn` (z-index above the overlay
`::after`) per card; on click `resolveItemId(href)` maps the decoded slug→id via
a cached advanced-view manifest map (`getAlbumSlugMap`), falling back to scraping
the file page's `data-file-id`, then `downloadSingleFile(id, name)`.
`downloadSingleFile` sets `jobRunning` so only one download runs at a time.

**When BunkerDL breaks:** step 2/3/4 are the usual culprits (endpoint/headers/
crypto/referer/CDN-domain change). Update `resolveFileUrl` / `apiEndpoint` /
`xorDecrypt` / the download `Referer` / `@connect` against gallery-dl's current
`bunkr.py`, bump `@version`. If enumeration breaks, the `window.albumFiles` shape
changed → fix `parseAlbumFiles` (note it has a JSON-normalize tier 1 and a
tolerant per-object regex tier 2). balbums.st cards link to external
`bunkr.<tld>/a/<id>`; `fetchAlbum` fetches `?advanced=1` cross-origin and reuses
the same parse. See [[project-setup]].
