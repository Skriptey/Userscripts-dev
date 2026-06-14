# Example: Hello World

A minimal **template userscript**. It adds a small "Hello from Skriptey" badge to
the bottom-right of [example.com](https://example.com). Use it as the starting
point for a new script.

## Install

Install a userscript manager ([Tampermonkey](https://www.tampermonkey.net/) or
[Violentmonkey](https://violentmonkey.github.io/)), then:

➡️ **[Install Example: Hello World](https://skriptey.github.io/Userscripts/example-hello-world/example-hello-world.user.js)**

Or open
[`example-hello-world.user.js`](./example-hello-world.user.js) and your manager
will offer to install it.

## Use this as a template

1. Copy this folder to `scripts/<your-slug>/` and rename the `.user.js` to
   `<your-slug>.user.js` (folder name and file name must match the slug).
2. Update the metadata block — at minimum `@name`, `@description`, `@version`,
   `@match`/`@include`, `@grant`, and the `@downloadURL` / `@updateURL`
   (swap `example-hello-world` for your slug).
3. Write your logic inside the IIFE.
4. Run `npm run validate` to check the metadata, then open a pull request.

See the repo [CONTRIBUTING guide](../../CONTRIBUTING.md) for the full conventions.

## License

GPL-3.0-or-later — see the repository [LICENSE](../../LICENSE).
