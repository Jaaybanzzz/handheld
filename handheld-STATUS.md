# Handheld — status
_Updated 2026-12-25 17:19 · checkpoint 8_

## State
An installable iPhone web app that runs Game Boy, Game Boy Color and Game Boy Advance files on the mGBA core. Built, published to GitHub Pages, and **confirmed working on the user's iPhone**. The project is delivered. What is left is only incidental detail — audio, frame pacing and the share-sheet export have not been individually reported on, and the friend-to-friend save swap has not been done with a second real phone.

## Done and verified
| Item | Verified by |
|---|---|
| mGBA core boots and renders | Hand-built test ROM painted its screen at 240×160 |
| In-game saves persist on device | Test cart booted green after a full page reload |
| Save states (slot 1) | `saveState` returned true; `/data/states/savetest.ss1` present in IndexedDB |
| Friend-save import restarts the game on it | Imported blank `.sav` → cart booted red again |
| Replaced save is backed up | `/data/saves/savetest.backup.sav` present |
| 8-way d-pad direction mapping | `node test.mjs` — 9 assertions |
| Service worker supplies isolation headers | `handheld-plain` (no headers of its own) → `crossOriginIsolated: true` |
| Site is published and reachable | `curl` 200 on `/` and `/mgba/mgba.wasm` |
| Portrait and landscape layouts | Screenshots at 375×812 and desktop |
| Runs on a real iPhone | User confirmed, 2026-12-24 |
| Landscape: no page scroll, all controls reachable, picture unsquashed | Measured at 3 iPhone sizes; user confirmed on device 2026-12-24 |
| Delete a game, keeping or removing its save | Deleted the ROM, saves stayed; re-added the game and it booted green |
| 8 save-state slots with timestamps | Saved slot 3, reopened showing its time, loaded it back |
| Auto-resume offer | Prompt appeared on reopening; declining still starts the game |
| Hold-to-fast-forward | Press/release tracked, no errors, 'ff' never reaches the core |
| Delete button fits and is tappable on a phone | Measured 44x44 inside a 375px viewport, plus a screenshot |
| Themes: 8 bodies x 8 button colours, 12 presets, own screen | Mixed Vapor->lime, persisted; every variable resolves; no errors |
| Portrait borders take the theme colour, not white | Measured rgba(0,0,0,.18) on DMG instead of translucent white |
| Cartridge catalogue library, bezel and wordmark | User confirmed on device 2026-12-25; measured at 375x812 and 844x390, scrolling checked at 15 and 40 cards |
| No white bar in the iPhone safe area | User confirmed gone on device after body gained a solid colour under its gradient |
| Retro controls, d-pad with no centre square | Built in the forked session; verified here, all seven controls hit-test, diagonals intact |

## Not verified
| Item | Why not |
|---|---|
| Haptics | `navigator.vibrate` is not supported by iOS Safari; the call is harmless but likely does nothing on your phone |
| Auto-resume actually restoring | The prompt was verified; accepting it and checking the restored frame was not |

## Not individually reported on
| Item | Note |
|---|---|
| Audio quality and frame pacing | Working overall per the user; not measured |
| iOS share-sheet export | Not separately confirmed |
| Save swap between two real phones | Needs a second person with the app installed |

## Blocked / needs the user
_Nothing._

## Decisions
| Decision | Why | When |
|---|---|---|
| Web app, not native iOS | Build machine is Windows; native requires a Mac with Xcode. User chose free hosting over a native build | 2026-12-23 |
| mGBA via `@thenick775/mgba-wasm` | Writing an emulator from scratch would not be cycle-accurate; mGBA is what RetroArch and mobile emulators build on. MPL-2.0 | 2026-12-23 |
| Service worker injects COOP/COEP | The core uses threads, so it needs `SharedArrayBuffer`, which needs cross-origin isolation. Static hosts cannot set headers, so the app sets its own and reloads once | 2026-12-23 |
| Public GitHub repo | Free Pages hosting requires it. Contains only app files — no ROMs, nothing from the vault | 2026-12-24 |
| Commits use the GitHub no-reply address | Keeps the personal Gmail out of public history | 2026-12-24 |
| Export is the raw `.sav`, not a custom format | It is what a real cart holds, so it also works in Delta, mGBA and most other emulators | 2026-12-23 |

## Next
1. Swap a save with a friend once they install the link — the one flow that needs a second phone.
2. Report anything off on the device; audio and the share sheet have not been separately checked.
3. Pushes to `main` go live after roughly 10 minutes of cache.
