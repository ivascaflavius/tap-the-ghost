# Tap the Ghost: how it works

Plain HTML, CSS and JavaScript modules. No framework, no libraries, no build step, no server. One look, because it's always night.

## Files

| File | What's in it |
|---|---|
| `index.html` | The creature and icon drawings, the manor, and the screens without their words |
| `js/rules.js` | Who appears, when, for how long, and points. Knows nothing about the screen, clock or `Math.random()` |
| `js/game.js` | One night: the clock, taps, lives, events, pausing, the guided first round |
| `js/screens.js` | Every screen around the game, and moving between them |
| `js/store.js` | What's saved, checked when it's read back |
| `js/rewards.js` | Badges, and the looks they unlock |
| `js/windows.js`, `scene.js`, `effects.js`, `sound.js` | The windows and faces, the manor's surroundings, sparks and messages, all audio |
| `js/text/en.js`, `ro.js` | All wording, in the same shape |
| `js/navigation.js`, `phone.js`, `updates.js`, `errors.js` | Back, keeping the screen lit, updates and installing, the error screen |
| `art/cover.html` | Draws the cover from the game's own pictures. Open it from the web server at 1280 × 640 and save the picture as `cover.png` |

## Rules worth knowing

- Everything follows from how many creatures have appeared (`n`). How long they wait falls towards 0.7 s and then very slowly to 0.42 s. Late on, pairs and events make it hard, not raw reflexes.
- **Difficulty** multiplies the waiting time and the gaps, and moves when pairs begin. The numbers are together in `DIFFICULTIES`. A simulated player in `tests/rules.test.js` checks that Relaxed outlasts Normal, and Normal outlasts Fast.
- Scores are kept for each difficulty. Badges can be earned on all of them, since they only change looks.
- **Every creature has its own random generator**, made from the night's seed and `n`, so how someone plays never changes what comes next.
- **A Daily Night is always Normal**, seeded by the date on the device. A test holds one night's exact order: changing the rules changes today's night for people already playing it.
- After losing a life everyone leaves for a moment, so one hasty tap can't cost two lives.
- While paused the creatures hide, so pausing is no way to study them. Resuming counts 3-2-1.
- A night isn't saved. Reloading in the middle ends it without a score.

## Behaviour

- Pauses when the page is hidden. Not on `blur`, which also fires for the developer tools or a click on another window.
- Back and Escape take one step: close a dialog, pause, resume, or return to the menu. Only on the menu does Back leave.
- The screen stays lit while playing, until nobody has touched it for 5 minutes.
- On every screen the title and buttons stay, and the middle scrolls.
- Installing is offered on the results screen until someone says "Not now", and always in Settings. iPhones and iPads get instructions, since they have no install prompt.
- The Update button appears on the menu only, so an update never interrupts a night.
- Both orientations work. There are no on-screen controls: you tap the windows.

## Saved data

In `localStorage`, each key starting with `ttg-`. Normal keeps its scores under `ttg-scores-v3`; the others add `-relaxed` or `-fast`. Keep the names, or players lose their records.

## Versions

Raise `APP_VERSION` in `js/version.js` and `version` in `package.json` together. Publishing stamps the build into `sw.js`.
