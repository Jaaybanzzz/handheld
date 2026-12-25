# Handheld — snapshots

## 2026-12-24 00:04 — Handheld published and live on GitHub Pages

**What:** The GB/GBC/GBA web app went live at https://jaaybanzzz.github.io/handheld/ (public repo `Jaaybanzzz/handheld`, Pages serving `main` at `/`). Three commits pushed. The repo holds only app files — no ROMs, nothing from the vault — and commits use the GitHub no-reply address, so the Gmail address stays out of public history.

**Why it matters:** This is the delivery path chosen over a native iOS app, because the build machine is Windows and Xcode was never an option. The link is also the install path for friends, which is what makes save swapping work: both sides run the same app.

**Evidence:** `gh api -X POST repos/Jaaybanzzz/handheld/pages` returned `https://jaaybanzzz.github.io/handheld/`; `curl` on `/` and `/mgba/mgba.wasm` both returned 200.

## 2026-12-24 00:04 — Save persistence proven with a hand-built test cart

**What:** A 4 KB GBA ROM was hand-assembled that paints red on first boot and green once it finds its own SRAM save. After a full page reload it booted green. Save states, friend-save import (game restarted on the imported save) and the automatic `<game>.backup.sav` all worked; IndexedDB held the ROM, save, backup and state.

**Why it matters:** This proves the core requirement — saves survive on the device, and a foreign `.sav` can replace one — without needing a commercial game to test against. It is reusable for every future change.

**Evidence:** Green screenshot after reload; IndexedDB keys `/data/saves/savetest.sav`, `/data/saves/savetest.backup.sav`, `/data/states/savetest.ss1`. Cart at `%TEMP%\claude\s\179410692760\scratchpad\savetest.gba` (scratch — will be cleared).

## 2026-12-24 00:04 — The in-app browser cannot test the live site

**What:** On `github.io` the Claude browser pane refuses to register the service worker ("unknown error occurred when fetching the script"), even though `sw.js` serves 200. Without it the page gets no cross-origin isolation and the core cannot start. A header-less local server (`handheld-plain`, port 8081) reproduces GitHub Pages faithfully and works there: `crossOriginIsolated: true`, headers injected by the worker.

**Why it matters:** The live URL cannot be verified from this machine's agent browser. Real-device testing on the iPhone is the only way to confirm the hosted app, and `handheld-plain` is the substitute for everything else.

**Evidence:** `navigator.serviceWorker.register('sw.js')` → `TypeError` on github.io; same call succeeds on `localhost:8081` with `headerViaSW: "require-corp"`.

## 2026-12-24 00:04 — Two bugs found and fixed, both logged

**What:** (1) The local test server returned the home page as `application/octet-stream`, so the browser downloaded it instead of opening it — `extname('')` on the fallback path. (2) A failed service-worker registration threw past the status line, leaving the page frozen on "Starting the core…" forever instead of explaining itself.

**Why it matters:** The second one is the one a user would actually hit: on any browser that blocks the worker, the app now says what is wrong rather than appearing to hang.

**Evidence:** Both appended to `~/.claude/skills/roach-killer/bug-log.md` (2026-12-23 and 2026-12-24 entries); fixes in commits `5eb6f15`, `a84bb19`, `d575430`.

## 2026-12-24 00:10 — Confirmed working on the user's iPhone

**What:** User reported the live app working on their iPhone. This is the first run on real hardware: Safari, Add to Home Screen, and a real game rather than the test cart.

**Why it matters:** Clears the central unknown. Everything up to here was proven on Windows against a 4 KB hand-built cart; the device was the one thing that could not be simulated. The web-app-over-native decision is now validated end to end.

**Evidence:** User confirmation. Not independently measured from this machine — audio quality, frame pacing and the share-sheet export have not been individually reported on.

## 2026-12-24 00:42 — Landscape bug was three faults, not one

**What:** The reported "page moved and buttons got mapped weirdly" in landscape turned out to be three independent defects stacked: the document could scroll at all; the landscape side columns were narrower than the controls they held, putting the A button past the right edge where a touch hit nothing; and the first attempt at fixing that squashed the picture to a 1.294 aspect instead of 1.5.

**Why it matters:** Only the first was the reported symptom. The A button being unreachable would have read to the user as the same "weird mapping" and would have survived a scroll-only fix. Two of the three were found by measuring rather than by looking — the screenshot alone looked plausible.

**Evidence:** `elementFromPoint` at each control's centre returned `a: MISS` before the fix; measured picture aspect 1.294 → 1.498. After: no misses, aspect 1.5, zero overflow, forced `scrollTo(0,500)` leaves `scrollY` at 0 — verified at 844×390, 667×375 and 375×812. `aspect-ratio` was tried and failed (attempt 2) because a definite height overrides it. Commit `3d624ef`.

## 2026-12-24 00:35 — A button that passed every test and no human could tap

**What:** Delete shipped broken: the ✕ rendered 343px wide on a 375px screen, running 133px past the right edge, so on the phone there was no visible button. `#games button { width: 100% }` outranked `.del-btn { width: 44px }` because an id selector beats a class, and `flex: 0 0 auto` stopped it shrinking.

**Why it matters:** Every automated check passed, because they clicked the button with `element.click()` in script — which ignores layout entirely and works on a button that is off-screen or zero-width. Functional verification said yes while the feature was unusable. The user found it in seconds.

**Evidence:** Measured `delBtn {w: 343, left: 165, right: 508}` against `viewport: 375` before; `{w: 44, right: 359}` and `fitsOnScreen: true` after, plus a screenshot at 375px. Logged in `bug-log.md` with the rule: assert a touch target's rect against the screen edge and look at it, never only click it in script.

**Also:** the forked session committed its theme work (`fe7148f`) with this fix folded in, so two sessions are now pushing to the same `main`.

## 2026-12-24 00:46 — Two sessions, one stylesheet, no lost work

**What:** The fork was told directly by the user to round the buttons while this chat was told to redo the themes — both in style.css. Rather than race it, the colour variables went into a new themes.css loaded after it, and the fork kept the shape rules in style.css. Both landed (dbcb726, 15bdfae) with nothing overwritten.

**Why it matters:** The earlier collision cost a duplicate `#del` dialog. Splitting by FILE rather than by agreement is what actually made it safe — an agreement to edit different regions of one file still loses work, because every write rewrites the whole file.

**Evidence:** The fork independently verified 15bdfae boots and every variable its shape rules depend on resolves. Dead `[data-theme]` blocks removed afterwards in one commit, once the file had a single owner.

## 2026-12-24 00:46 — Themes rebuilt as two axes

**What:** Colour became [data-shell] × [data-buttons] — 8 bodies, 8 button colours, freely mixed, with 12 presets and a live preview, on its own screen off the library instead of inside the in-game menu. DMG is now a real grey shell with a green-grey bezel.

**Why it matters:** The user asked for "more options and combos". Two axes give 64 combinations from 16 values, where a preset list would have needed 64 entries to match.

**Evidence:** Picked Vapor then switched buttons to lime; attributes went plum/pink then plum/lime and persisted. A separate bug fell out: theme-color was read from the body's computed background, which is transparent now the body paints a gradient, so the iPhone status bar was being set to an invalid colour.

## 2026-12-24 09:11 — The white bar, and a wrong fix shipped first

**What:** A white strip sat across the bottom of the installed app, in the home-indicator area, from launch. The first fix painted html and did nothing. The real cause: an installed iOS app fills the safe-area strips from the body's background COLOUR, and the body paints a gradient, which leaves background-color transparent. iOS had nothing to sample and used white. A solid colour under the gradient fixed it.

**Why it matters:** The same root cause had already bitten once, when the iPhone status-bar tint came back as rgba(0,0,0,0). That was patched at the symptom by reading the --bg token, and the cause was left alone, so it surfaced again somewhere else. A gradient does not fail when something samples its colour: it returns a plausible transparent value. Nothing in the app may sample getComputedStyle().backgroundColor.

**Evidence:** The user's screenshot showed the strip under the home indicator with the app otherwise correct. Confirmed gone on device after the body gained a solid colour and the service worker cache was bumped to v2.

## 2026-12-24 09:11 — Verified against the wrong thing, twice in one day

**What:** Both of the day's real defects survived a check that claimed to cover them. The delete button was verified with a JavaScript click, which ignores layout, while it sat 133px off the right edge of the screen. The d-pad's centre was verified from a full-pad screenshot too small to show a 1px rim. Every check either session ran today was against localhost; the user runs a Home Screen install with a service worker in front of it.

**Why it matters:** A check that cannot observe the failure is not evidence, and it is worse than no check, because it is recorded as proof. The cache bump matters for the same reason: until it landed, a screenshot from the phone did not reliably say which version produced it.

**Evidence:** Delete measured 343px wide on a 375px screen once measured rather than clicked. The d-pad rim only appeared when zoomed to the centre at full size.

## 2026-12-24 12:11 — The library became a catalogue

**What:** Games are no longer file rows. Each is a cartridge drawn in CSS, shaped and coloured by system, beside its details in mono: system, size, save status, last played. The screen sits in a recessed bezel under a moulded wordmark. Save slots read as catalogue lines with a compact stamp.

**Why it matters:** The user asked for a mix of "a real plastic object" and "a collector's catalogue", so the two halves were split by screen: the player is the object, the library is the catalogue. Drawing the cartridge rather than fetching box art means every ROM gets one, including hacks and homebrew that no art database has.

**Evidence:** References pulled from the Taste Engine: a Game Boy spec-sheet poster for treating hardware as a catalogue entry, and Swiss product catalogues (theessential, Caravan) for the mono label voice. Verified at 375x812 and 844x390: the card holds a full ROM name without clipping, the picture stays at exactly 1.5 undistorted, the wordmark hides in landscape, nothing overflows.

## 2026-12-24 12:11 — Two silent edits, caught by one assert

**What:** Three edits to app.js were written in one pass without checking they applied. Two did nothing: the file had CRLF endings after a pull, so multi-line matches failed, and one line held an em dash that the shell mangled. The single plain-ASCII line applied, which made the file look edited.

**Why it matters:** This is the same failure as the morning's: a change believed to be in place because nothing objected. A silent no-op is worse than an error, because the verification that follows tests the old code and passes. Every replacement now asserts it matched exactly once, and the whole script fails without writing if any does not.

**Evidence:** The slot list still rendered the old date format after the "edit". grep on the file showed the original line intact.

## 2026-12-25 17:19 — Catalogue look confirmed on device

**What:** The user confirmed the cartridge catalogue, the recessed bezel and the moulded wordmark look right on their iPhone. Nothing needed changing after the device check, which is the first time today that has been true.

**Why it matters:** Every earlier round reached the phone with something broken, because the checks ran in a desktop browser against local files. This round the cache was bumped before they looked, and both sessions measured rather than eyeballed — including scrolling at 15 and 40 cards, which neither the design nor the single game on screen would have exercised.

**Evidence:** The user's own words on device. Independent scroll verification from the forked session at 40 tiles.

## 2026-12-25 17:19 — These three files were renamed outside this session

**What:** README.md, STATUS.md and SNAPSHOTS.md became handheld-*.md while this session was idle, by another session maintaining the vault: Projects MOC.md links `[[handheld-README]]`, and Obsidian resolves wikilinks by bare filename across the whole vault, so plain README would collide with every other project's.

**Why it matters:** Two consequences nobody chose together. GitHub only renders a file named exactly README.md on a repository's front page, so the repo now shows none. And a commit of this session's captured the renames under a message about the device confirmation, because the content edit it meant to make had already failed — a commit whose message does not describe its diff.

**Evidence:** b49a2c0 contains three renames and no content. Projects MOC.md line 27 carries the wikilink.
