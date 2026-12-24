# Handheld — status
_Updated 2026-12-24 00:04 · checkpoint 1_

## State
An installable iPhone web app that runs Game Boy, Game Boy Color and Game Boy Advance files on the mGBA core. It is built, tested on this PC, and published to GitHub Pages. Everything works that can be checked from Windows. What remains is a real run on the iPhone — a commercial game, sound, and the iOS share sheet — none of which can be exercised from here.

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

## Not verified
| Item | Why not |
|---|---|
| Runs a real commercial game | No ROM on this machine; only the 4 KB test cart |
| Audio | Never exercised; no game with sound was run |
| iOS share sheet export | `navigator.share` with files is iPhone-only |
| Add to Home Screen / offline launch | Needs the actual device |
| The live github.io URL end to end | The in-app browser refuses service workers on that origin |

## Blocked / needs the user
| Item | Needs |
|---|---|
| Final confirmation | Open the link in Safari on the iPhone, add to Home Screen, load a real game |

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
1. Open https://jaaybanzzz.github.io/handheld/ in Safari on the iPhone, Add to Home Screen, load a real game.
2. Check sound, frame rate and the ☰ → Export save file share sheet on the device.
3. Report anything off; pushes to `main` go live after roughly 10 minutes of cache.
