---
name: private-scripts
description: A scripts/<slug>/.privatescript marker keeps a userscript out of the index AND out of the public mirror entirely. Read before changing build-index.mjs or publish.yml.
metadata:
  type: project
---

**Convention added 2026-06-15.** To keep a userscript unpublished, drop an empty
**`.privatescript`** file in its `scripts/<slug>/` folder.

- `tools/build-index.mjs` skips such folders → not listed, not copied to `site/`.
- `.github/workflows/publish.yml` removes such folders before mirroring → the
  script never reaches the public repo at all (lives only in this private repo).

It's genuinely private, not just unlisted. A private script still needs valid
metadata to pass `validate-metadata.mjs` (which checks presence of required keys,
not URL patterns) — point its `@downloadURL`/`@updateURL` wherever it's actually
distributed, if anywhere. See [[split-repo-architecture]].
