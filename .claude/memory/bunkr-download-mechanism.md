---
name: bunkr-download-mechanism
description: How Bunkr downloads resolve NOW — dl.<host>/api/_001_v2 (unencrypted) + glb-apisign.cdn.cr signing. The old apidl.bunkr.ru+XOR+get.bunkrr.su path is DEAD. Read before fixing BunkrDL.
metadata:
  type: reference
---

How **BunkrDL** (`scripts/BunkrDL/`) gets files off Bunkr. **Mechanism
RE-VERIFIED live against bunkr.cr on 2026-06-16** (curl + Python, real browser
UA) — downloaded an 839 MB file end-to-end (HTTP 200). Bunkr **changed the whole
resolution flow**; BunkrDL v1.4.0 still uses the old, now-dead path, which is why
downloads hang at "0/1 · 0 B". Public/technical info only.

## Current flow (verified end-to-end)

1. **Album enumeration — `window.albumFiles` (still present).** `/a/<id>` (and
   `?advanced=1`) sets `window.albumFiles = [{ slug, name, original, extension,
size, thumbnail, timestamp }, …]`. ⚠️ **The numeric `id` is GONE from
   albumFiles** (it used to be there) — the slug is the only stable key now, so
   the numeric file id has to be read from each file page.
2. **File id — from the file page.** `/f/<slug>` contains
   `data-file-id="<numeric id>"` and a primary download button
   `href="https://dl.bunkr.<tld>/file/<id>"`. Single-file pages have it directly;
   for an album, fetch each `/f/<slug>` to get its id.
3. **Resolve — `POST https://dl.bunkr.<tld>/api/_001_v2`** (the file's own `dl.`
   host, **NOT** `apidl.bunkr.ru`), body `{ "id": "<numeric id>" }`,
   `Content-Type: application/json`. Response is **UNENCRYPTED**:
   `{ "mediafiles":"https://<sub>.cdn.cr", "original":"<filename>",
"path":"/storage/media/<uuid>.<ext>" }`. **No XOR / no SECRET_KEY any more.**
   (Legacy `apidl.bunkr.ru/api/_001_v2` still answers but returns the old
   `{encrypted,url}` form — do NOT use it.)
4. **Sign — `GET https://glb-apisign.cdn.cr/sign?path=<encodeURIComponent(
pathname)>`** (`credentials: omit`), where `pathname` is the path part of
   `mediafiles + path`. Response: `{ token, ex }`.
5. **Download URL** = `mediafiles + path` + query `n=<original>&token=<token>&
ex=<ex>`. GET it — **no special Referer needed**; the `token`/`ex` signature is
   what authorises it (the unsigned URL is `403`). Media host is `*.cdn.cr`
   (rotating subdomain, e.g. `c2no2-b.cdn.cr`). Use `GM_xmlhttpRequest` for the
   binary (cross-origin; arraybuffer/blob).

**@connect:** `dl.bunkr.<tld>` (resolver), `glb-apisign.cdn.cr` (signer),
`cdn.cr` (media — rotating `*.cdn.cr`, so it relies on subdomain matching), the
bunkr TLDs (album/file HTML), `balbums.st`. **v1.5.2** adds **explicit**
`dl.bunkr.cr` + `glb-apisign.cdn.cr` entries (belt-and-braces for managers that
don't subdomain-match — though TM/VM/GM all do, so this was hardening, not the
fix), gives non-blob API calls a **45 s timeout**, and **surfaces failures**
(panel `❌` + `[BunkrDL] … failed` console log) instead of leaving `downloadSingleFile`'s
panel frozen at "0/1 · 0 B" with no `catch` (the real reason in-browser downloads
looked like a hang). **v1.5.3** adds a visible ZIP-build progress indicator
(`setZipping`: determinate % plus a compositor "sheen" so a live zip is distinct
from a frozen one) and surfaces ZIP build failures on the panel (`zipFailed`), not
just the scrolling log. **v1.5.4** makes the settings menu re-register on change
(`refreshMenu` tracks command ids + `@grant GM_unregisterMenuCommand`) so each
"(current: …)" label refreshes on reopen instead of looking stale until a reload
(userscript managers can't repaint a menu label in place; toggles already applied
immediately via `saveSetting` — only the label was stale).

## Why v1.4.0 is stuck at "0/1 · 0 B" (root causes)

- resolves via `apidl.bunkr.ru/api/_001_v2` expecting the `{encrypted,url}` +
  XOR form — that path is the **old** one;
- Referer host `get.bunkrr.su` is **DNS-dead** (curl → 000);
- relies on `albumFiles[].id`, which **no longer exists**;
- never performs the new **sign** step, so even a correct CDN URL is `403`.

The MIT reference scripts (Bunkrr DL Button gf#478824 = `gimmeurl`; bunkr video
downloader gf#461808 = click native `.text-primary`) are **also stale** — their
`gimmeurl` endpoint 404s now. The live path is the `dl.<host>` + sign flow above.

## Unchanged script behaviours (reuse on rewrite)

- Filenames decoded via `decodeFileName` (`+` and `%20`/`%xx` → space) before
  zip/save. Album title from `og:title`.
- Downloads use a worker pool (`concurrency` 1–8); ZIP packing serialized via a
  promise chain; each file size-verified vs the manifest (`< expected` → retry).
- **Resume**: completed **slugs** (the manifest no longer has ids) + next ZIP
  part under `GM` key `resume:<\/a\/id>`, committed only after a ZIP saves;
  "Clear resume data" wipes `resume:*`.
- Single-file pages → `setupBunkrFile` → read id+host from the page's
  `dl.bunkr.<tld>/file/<id>` download button → `downloadSingleFile` (no ZIP).
  Album grid per-item buttons (`div.theItem`) → `setupAlbumItemButtons` →
  `resolveItemId` fetches `/f/<slug>` for the id+host.
- Targeting: `@include` regex matches all Bunkr TLDs/subdomains for `/a/` and
  `/f//v//i//d/`; explicit `@match` lines are a fallback; `boot()` path-gates.
- `useGmDownload` saves via `GM_download` with an `<a download>` fallback.

**When it breaks again:** re-verify steps 3–5 (resolver host/shape, the sign
service URL/params, the signed-URL query keys). See [[project-setup]].
