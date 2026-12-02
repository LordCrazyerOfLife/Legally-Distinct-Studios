# NaBlooLife mod compiler

Packs one `.js` mod and an assets folder into a single self-contained `.js` file (assets embedded as base64).

    node mod-compiler.js my-mod.js assets -o my-mod.compiled.js --name my-mod

Inside your mod code you get `asset("img/a.png")` (blob URL), `asset.data()`, `asset.text()`, `asset.bytes()`,
`asset.blob()`, `asset.resolve("...asset://x...")`, `asset.has()`, `asset.list()` and `MOD_NAME`.
Options: `-o`, `--name`, `--max-kb N` (default 8192), `--no-check`. Needs Node 18+, no dependencies.
Base64 adds about a third to every asset, so compress images, audio and video first (ffmpeg works well).
