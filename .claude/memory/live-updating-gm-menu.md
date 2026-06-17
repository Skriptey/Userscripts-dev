---
name: live-updating-gm-menu
description: Reusable pattern for live-updating userscript-manager menu labels (GM_registerMenuCommand re-register + GM_unregisterMenuCommand) — apply to any script whose menu shows stateful "…: on/off" captions.
metadata:
  type: reference
---

How to make a userscript-manager menu's command **labels update live** when a
setting changes, instead of showing a stale `…: on/off` caption until reload.
First implemented in **ITAMenhancer v1.4.0** (`registerMenu`/`rebuildMenu`/
`buildMenu`); reuse it in BunkrDL and any future script. See
[[itam-enhancer-mechanism]].

**Why it used to "look dead":** the old code called `GM_registerMenuCommand` once
at startup, so a command's caption was fixed for the page's life. Flipping a
setting updated storage but not the visible label.

**The fix (works on current Tampermonkey + Violentmonkey):**

- `@grant GM_unregisterMenuCommand` (in addition to `GM_registerMenuCommand`).
- Keep a **declarative list** of commands (`buildMenu()`), each label computed from
  the live `settings` at build time.
- On every change, **rebuild**: unregister the previous command ids, then register
  them all again (`rebuildMenu()`), so captions reflect current state.
- Register with the options object `GM_registerMenuCommand(label, fn, { id, autoClose:false })`:
  Tampermonkey updates a command **in place** when re-registered with the same
  `id`, and `autoClose:false` keeps the menu **open** after a click so the flip is
  visible immediately. Violentmonkey re-renders its menu when commands change.
- **Graceful fallback:** if `typeof GM_unregisterMenuCommand !== 'function'` (e.g.
  classic Greasemonkey), build the menu **once** and let labels refresh on the next
  page load — never re-register without unregister or you pile up duplicates.

**Gotchas:**

- Wrap the options-object register in try/catch and fall back to
  `GM_registerMenuCommand(label, fn)` — older managers may reject the 3rd-arg object.
- Store whatever the register call RETURNS as the id and unregister by that (don't
  assume the manager honours your `id`), so teardown is duplicate-proof either way.
- This refreshes the **menu label** only. On-page UI injected at load still needs a
  reload (or a separate live re-render) to apply a toggle to what's already shown —
  say so in the toast/docs.
