# MWBM intAppsAPI update checker (issue #114)

Researched 2026-11-15 from `MWBMPartners/MWBM-intAppsAPI` (v0.3.0, `https://api.mwbmpartners.ltd`; attach
read-only with `add_repo`; OpenAPI at `web/docs/openapi.json`).

- Update endpoints: `GET /v1/updates/{app_slug}` (active channels) and
  `GET /v1/updates/{app_slug}/{channel}?version=x.y.z` → current version, `update_available`, `client_version`.
- Auth for app calls is three-factor: `X-App-ID` (UUID) + a `User-Agent` prefix + `X-API-Key`; HMAC only for
  POST/PATCH/DELETE. Apps and channels are registered by an admin on the server.
- **Problem:** our scripts are public, so any key inside them is public.

**Owner decisions (2026-11-15):** add a **keyless public update endpoint** to the API (a change in that repo,
not made yet); register **one shared "Userscripts" app** with a channel per script; **update check only,
no analytics payload**. Open: how `alpha`/`beta`/`release-candidate`/`main` map to channels.

Script side, once the endpoint exists: `GM_xmlhttpRequest` + `@connect api.mwbmpartners.ltd`, a manager-menu
toggle, at most one check per 24h per script (stored with `GM_setValue`), fail silently offline, document
what is sent (script slug, installed version, user agent) in each README and wiki page.
