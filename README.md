![Tap the Ghost: a haunted manor under a full moon, with a creature in every window](art/cover.png)

# Tap the Ghost

A spooky arcade game in a haunted manor: tap the bad guys, spare the good ones, and see how long you last.

### [▶ Play it now](https://ivascaflavius.github.io/tap-the-ghost/)

Nothing to download and no account. It runs in the browser on phones, tablets and computers, in English and Romanian, and you can install it from there to play offline.

## How to play

Creatures look out of the manor's windows, wait a moment, then leave. The longer you last, the faster they come. You have **3 lives**, and the night ends when they run out. Your first night starts with a short guided round.

| What happens | Result |
|---|---|
| Tap a **bad guy** (ghost, vampire, werewolf, pumpkin, zombie, witch) | **+3** × combo |
| Tap one quickly | **PERFECT**: **+2** more × combo |
| A bad guy escapes | **−1**, combo lost |
| **3 bad guys escape in a row** | **Lose a life** |
| Tap a **good guy** (dog, cat, rabbit, panda) | **Lose a life**, combo lost |
| A good guy leaves safely | **+1** |
| Tap an empty window | Combo lost |

Bad guys tapped in a row build the **combo**: ×2 at 5, ×3 at 10, ×4 at 20, ×5 at 35.

**Tricks.** Ghosts fade in and out, zombies take two taps, werewolves are quick, vampires fly to another window, and witches pose as cats until you notice the yellow eyes.

**Rare visitors.** The golden ghost is worth +10 but gone in a blink. The heart fairy gives a life back. The bomb is best left alone.

**Night events.** In a blackout only eyes show: slanted is bad, round is good. A ghost rush brings bad guys only. A blood moon doubles your points.

## Ways to play

- **Relaxed, Normal or Fast**, each with its own best scores
- **Daily Night:** the same creatures in the same order for everyone, new every day
- **13 badges** that unlock zap effects and decorations for the manor

## Good to know

- Scores, badges and settings stay on your device. The game sends nothing, and has no ads or tracking.
- **Keyboard:** `1 2 3` / `Q W E` / `A S D` / `Z X C` match the windows from top to bottom. `Esc` or `P` pauses.
- **Less motion & flash** in Settings calms the picture. It follows your device at first.
- This is a quick game of looking and tapping, so it can't be played with a screen reader. The menus work with one.

## Run it yourself

There's no build step. Serve the folder with any web server:

```bash
python3 -m http.server 4173
```

Then open <http://localhost:4173>. Opening `index.html` by double-clicking doesn't work, because browsers don't load modules that way. Local copies skip the offline worker, so you always see your latest edit. Add `?sw` to the address to try it.

The tests need Node 22 or newer:

```bash
npm test
```

How it all works is in [SPEC.md](SPEC.md).

## Publishing

Every push to `main` runs the tests and then publishes to GitHub Pages. This needs **Settings > Pages > Source** set to **GitHub Actions** once.

## Credits

An idea by [Flavius Ivașca](https://github.com/ivascaflavius), expanded and built using AI. It's a remake of *Zap the Ghost*, his Android game from 2012. Every drawing and sound is made by the game's own code.

## License

[MIT](LICENSE). Use it, change it and share it.
