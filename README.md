# 👻 Tap the Ghost

A spooky whack-a-mole arcade game set around a haunted manor on a starry night. Creatures pop up in the windows — tap the bad ones, spare the good ones, and see how deep into the endless night you can survive.

**▶️ Play it live: [https://ivascaflavius.github.io/tap-the-ghost](https://ivascaflavius.github.io/tap-the-ghost)**

This is a web remake of *Zap the Ghost*, an Android game I built with AndEngine, published in 2012, and delisted in 2016. Same idea, new name, and no app store required — it runs in any modern browser on desktop, tablet, or phone. The remake was designed by me and built with AI-assisted coding (Claude Code).

## How to play

The night never ends. Creatures appear in the manor's windows, wait a moment for your reaction, then retreat — and the longer you survive, the faster they come. Late in the night they start showing up in pairs. The game ends when you run out of lives. First-time players get a short guided run.

| Action | Result |
|---|---|
| Tap a **bad guy** (ghost, vampire, werewolf, pumpkin, zombie, witch) | **+3 points** × combo |
| Tap one quickly | **PERFECT** — **+2 bonus** × combo |
| Let a bad guy escape untapped | **−1 point**, combo breaks |
| Let **3 bad guys escape in a row** | the ghosts overwhelm you — **lose a life** |
| Tap a **good guy** (dog, cat, rabbit, panda) | **lose a life**, combo breaks |
| Let a good guy leave safely | **+1 point** |
| Tap an empty window | combo breaks |

You have **3 lives**.

### Combo

Consecutive bad-guy taps build a streak: **×2 at 5**, **×3 at 10**, **×4 at 20**, **×5 at 35**.

### Creature tricks

As the night goes on, the residents start showing their personalities:

- **Ghost** — fades in and out
- **Zombie** — slow, but takes two taps
- **Werewolf** — quick, and quicker still under a blood moon
- **Vampire** — turns into a bat and flits to another window
- **Witch** — poses as a cat first; the yellow eyes give her away
- **Pumpkin** — just grins

### Rare visitors

- **Golden ghost** — +10 points (× combo), but it only lingers for a blink.
- **Heart fairy** — tap her to win back a lost life (at most 3 visits a night).
- **Bomb** — looks tappable. Is not. Let it fizzle out instead.

### Night events

- **Blackout** — the lights go out and only eyes show. Slanted eyes are bad, round eyes are good.
- **Ghost rush** — bad guys only, and lots of them.
- **Blood moon** — double points.

### Daily Night

One special night per day, with the same creatures in the same order for everyone. Play as often as you like, keep your best, and share the result.

### Keyboard

`1 2 3` / `Q W E` / `A S D` / `Z X C` match the windows from top to bottom. `Esc` or `P` pauses.

## Features

- 👻 Hand-drawn SVG characters and icons — identical on every platform, with blinks, shocked faces and smug getaways
- 🏚️ A living manor behind every screen — it glows as your combo grows and falls apart as you lose lives
- 🌘 The moon crosses the sky through five moods, from Dusk to the Dead of night
- 📱 No letterboxing: phones zoom in on the house, wide screens show more of the grounds
- 🔊 All audio synthesized live with the Web Audio API — music, ambience, character voices, thunder — zero audio files, with separate music and effects volume
- 📊 Lifetime stats, 13 badges, and unlockable zap effects and manor decorations
- 🏆 Local leaderboard and Daily Night history, persisted in `localStorage`
- ♿ Keyboard play and a "less motion & flash" mode (follows your system setting by default)
- ⏸️ Fair pausing — creatures hide while paused, and come back after a 3-2-1
- 📳 Optional haptic feedback on supported devices (Android)
- 📥 Installable, and works offline
- 🚫 Zero dependencies, zero build step — plain HTML, CSS, and JavaScript

## Running locally

It's a static site, so any web server will do:

```sh
python3 -m http.server 4173
# then open http://localhost:4173
```

Or just open `index.html` directly in your browser (offline install needs a web server).

## Tech

- Vanilla JavaScript (no frameworks, no libraries)
- Inline SVG scene and sprite sheet with CSS animations
- Web Audio API for procedural sound effects and ambience
- A seeded random generator, so each Daily Night is the same for everyone
- A small network-first service worker for offline play
- `localStorage` for settings, leaderboard, stats, and badges
