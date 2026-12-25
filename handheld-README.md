# Handheld — GB / GBC / GBA for iPhone

An installable iPhone web app (Safari → Share → **Add to Home Screen**) that runs full-screen and offline.
Core: **mGBA** (MPL-2.0, `mgba/`, from `@thenick775/mgba-wasm` 2.7.1), the accurate emulator RetroArch and many mobile emulators build on.

- **Saves:** the game's own battery save (`.sav`, what a real cart holds) is stored on the phone (IndexedDB) right after the game writes it. Save states: ☰ → Save/Load state.
- **Swap with friends:** ☰ → Export save file → the iOS share sheet (AirDrop, Messages…). The friend: ☰ → Import a friend's save. The old save is kept as `<game>.backup.sav`. `.sav` files also work with mGBA, Delta and most emulators on other devices.
- **Run locally:** `node serve.mjs` → http://localhost:8080. Test: `node test.mjs`.
- **On the phone it needs HTTPS** (any static host: GitHub Pages, Cloudflare Pages, Netlify). `sw.js` adds the isolation headers the core needs, so no host config is required.
- No games are included. Use dumps of carts you own.

mGBA is © Jeffrey Pfau and contributors, MPL-2.0 (https://mozilla.org/MPL/2.0/). Source of this build: https://github.com/thenick775/mgba/tree/feature/wasm
